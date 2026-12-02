import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/lib/prisma.js';
import { normalizeEthiopianPhone } from '../src/utils/phoneUtils.js';
import {
    expireStaleListings,
    sendExpirationReminders,
    expireOldVipSubscriptions
} from '../src/services/cronService.js';
import {
    getAdminMarketplaceMetrics,
    broadcastAdminAnnouncement,
    AdminError
} from '../src/services/adminMetricsService.js';

async function main() {
    console.log('🔄 Day 14: Verifying Automated 14-Day Expiry Cron, Reminders & Admin Metrics...\n');

    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            await runTest();
            return;
        } catch (err: any) {
            if (attempt < 4 && !(err instanceof AdminError)) {
                console.log(`⚠️ Network / Database connection attempt ${attempt} failed. Retrying in 2 seconds (Attempt ${attempt + 1}/4)...`);
                await new Promise(r => setTimeout(r, 2000));
            } else {
                throw err;
            }
        }
    }
}

async function cleanupTestUsers(phones: string[]) {
    const existingUsers = await prisma.user.findMany({
        where: { phoneNumber: { in: phones } },
        select: { id: true }
    });
    if (existingUsers.length > 0) {
        const ids = existingUsers.map(u => u.id);
        await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
        await prisma.subscription.deleteMany({ where: { userId: { in: ids } } });
        await prisma.listing.deleteMany({ where: { brokerId: { in: ids } } });
        await prisma.wallet.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
}

async function runTest() {
    const addisPhone = normalizeEthiopianPhone('0911998877')!;
    const bahirDarPhone = normalizeEthiopianPhone('0922887766')!;

    await cleanupTestUsers([addisPhone, bahirDarPhone]);

    try {
        // 1. Setup 2 Brokers in Different Cities
        console.log('1️⃣ Setting up Test Brokers (Addis Ababa & Bahir Dar)...');
        const addisBroker = await prisma.user.create({
            data: {
                name: 'Abebe (Addis Ababa Broker)',
                phoneNumber: addisPhone,
                role: 'BROKER',
                operatingCity: 'ADDIS_ABABA',
                sectors: ['RESIDENTIAL'],
                isVerified: true,
                trustScore: 75
            }
        });

        const bahirDarBroker = await prisma.user.create({
            data: {
                name: 'Tadesse (Bahir Dar Broker)',
                phoneNumber: bahirDarPhone,
                role: 'BROKER',
                operatingCity: 'BAHIR_DAR',
                sectors: ['VEHICLE'],
                trustScore: 60
            }
        });

        // 2. Test expireStaleListings()
        console.log('\n2️⃣ Testing Automated 14-Day Stale Listing Expiry Sweep...');
        const staleListing = await prisma.listing.create({
            data: {
                brokerId: addisBroker.id,
                type: 'SUPPLY',
                category: 'RESIDENTIAL',
                dealType: 'FOR_RENT',
                title: 'Old Bole Studio (Past 14 Days)',
                city: 'ADDIS_ABABA',
                subcity: 'Bole',
                priceMin: 25000,
                commissionSplit: 'FIFTY_FIFTY',
                status: 'ACTIVE',
                expiresAt: new Date(Date.now() - 2 * 60 * 60 * 1000) // Expired 2 hrs ago
            }
        });

        const expireRes = await expireStaleListings();
        const refreshedStale = await prisma.listing.findUnique({ where: { id: staleListing.id } });
        const expiredNotifs = await prisma.notification.findMany({
            where: { userId: addisBroker.id, link: `/listings/${staleListing.id}` }
        });

        console.log(`   ⏰ Stale Listings Expired: ${expireRes.expiredCount} | New Status: ${refreshedStale?.status}`);
        console.log(`   🔔 Expiration Notice Sent: "${expiredNotifs[0]?.title}"`);
        if (refreshedStale?.status !== 'EXPIRED' || expiredNotifs.length !== 1) {
            throw new Error('expireStaleListings did not expire listing or notify owner!');
        }

        // 3. Test 48-Hour Expiration Reminders & Duplicate Spam Prevention
        console.log('\n3️⃣ Testing 48-Hour Expiration Reminders (with Spam Prevention)...');
        const expiringSoonListing = await prisma.listing.create({
            data: {
                brokerId: bahirDarBroker.id,
                type: 'DEMAND',
                category: 'VEHICLE',
                dealType: 'FOR_SALE',
                title: 'Toyota Corolla 2019 in Bahir Dar',
                city: 'BAHIR_DAR',
                subcity: 'Kebele 14',
                priceMin: 2200000,
                commissionSplit: 'NEGOTIABLE',
                status: 'ACTIVE',
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // Expires in 24 hrs
            }
        });

        const remind1 = await sendExpirationReminders();
        const remind2 = await sendExpirationReminders();
        const warningNotifs = await prisma.notification.findMany({
            where: {
                userId: bahirDarBroker.id,
                type: 'EXPIRATION_WARNING',
                link: `/listings/${expiringSoonListing.id}`
            }
        });

        console.log(`   ⏳ 1st Sweep Sent Reminder: ${remind1.listingIds.includes(expiringSoonListing.id)}`);
        console.log(`   🛡️ 2nd Hourly Sweep Prevented Duplicate Spam: ${!remind2.listingIds.includes(expiringSoonListing.id)}`);
        console.log(`   🔔 Warning Title: "${warningNotifs[0]?.title}"`);
        if (warningNotifs.length !== 1) {
            throw new Error(`Expected exactly 1 EXPIRATION_WARNING, got ${warningNotifs.length}`);
        }

        // 4. Test VIP Subscription Expiration Cron
        console.log('\n4️⃣ Testing Expired VIP Pass Cleanup...');
        const oldSub = await prisma.subscription.create({
            data: {
                userId: addisBroker.id,
                plan: 'VIP_MONTHLY',
                startDate: new Date(Date.now() - 31 * 86400000),
                endDate: new Date(Date.now() - 60 * 60 * 1000), // Ended 1 hr ago
                isActive: true
            }
        });

        await expireOldVipSubscriptions();
        const refreshedSub = await prisma.subscription.findUnique({ where: { id: oldSub.id } });
        console.log(`   ✅ Expired VIP Subscription Deactivated: isActive=${refreshedSub?.isActive} (Expected: false)`);
        if (refreshedSub?.isActive !== false) {
            throw new Error('Expired VIP subscription was not deactivated!');
        }

        // 5. Test Admin Marketplace Metrics (Addis Ababa vs Bahir Dar)
        console.log('\n5️⃣ Testing Admin Marketplace Metrics (Addis Ababa vs Bahir Dar)...');
        const metrics = await getAdminMarketplaceMetrics();
        console.log(`   📊 Total Brokers: ${metrics.brokers.total} (Addis: ${metrics.brokers.byCity.ADDIS_ABABA}, Bahir Dar: ${metrics.brokers.byCity.BAHIR_DAR})`);
        console.log(`   📊 Listings Breakdown: Active=${metrics.listings.byStatus.ACTIVE}, Expired=${metrics.listings.byStatus.EXPIRED}`);
        console.log(`   📊 Supply vs Demand: Supply=${metrics.listings.byType.SUPPLY}, Demand=${metrics.listings.byType.DEMAND}`);

        if (metrics.brokers.byCity.ADDIS_ABABA < 1 || metrics.brokers.byCity.BAHIR_DAR < 1) {
            throw new Error('Metrics city breakdown failed!');
        }
        if (metrics.listings.byStatus.EXPIRED < 1 || metrics.listings.byStatus.ACTIVE < 1) {
            throw new Error('Metrics listing status breakdown failed!');
        }

        // 6. Test Targeted City Broadcast
        console.log('\n6️⃣ Testing City-Targeted Admin Broadcast (BAHIR_DAR only)...');
        const broadcastTitle = 'Bahir Dar Broker Meetup';
        await broadcastAdminAnnouncement({
            title: broadcastTitle,
            message: 'Special Lake Tana real estate & auto broker networking update!',
            city: 'BAHIR_DAR'
        });

        const addisBroadcasts = await prisma.notification.count({
            where: { userId: addisBroker.id, title: broadcastTitle }
        });
        const bahirDarBroadcasts = await prisma.notification.count({
            where: { userId: bahirDarBroker.id, title: broadcastTitle }
        });

        console.log(`   📢 Bahir Dar Broker Received Broadcast: ${bahirDarBroadcasts === 1} (Expected: true)`);
        console.log(`   🛡️ Addis Ababa Broker Excluded: ${addisBroadcasts === 0} (Expected: true)`);
        if (bahirDarBroadcasts !== 1 || addisBroadcasts !== 0) {
            throw new Error('City-targeted broadcast filtering failed!');
        }

        console.log('\n🎉 DAY 14 VERIFICATION COMPLETE: Automated 14-Day Expiry Cron & Admin Metrics are 100% Operational!\n');
    } finally {
        console.log('7️⃣ Cleaning up test records...');
        await cleanupTestUsers([addisPhone, bahirDarPhone]);
        console.log('   ✅ Cleanup complete.');
    }
}

main()
    .catch((e) => {
        console.error('❌ Day 14 verification failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
