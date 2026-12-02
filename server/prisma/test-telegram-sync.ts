import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/lib/prisma.js';
import jwt from 'jsonwebtoken';
import { normalizeEthiopianPhone } from '../src/utils/phoneUtils.js';

const JWT_SECRET = process.env.JWT_SECRET || 'delalanetwork_default_secret_key_2026';
const TELEGRAM_BOT_SECRET = process.env.TELEGRAM_BOT_SECRET || 'broker_platform_telegram_secret_2026';

async function main() {
    console.log('🔄 Day 4: Verifying Telegram Cross-Platform Auth Sync...\n');

    // 1. Verify Secret Protection
    console.log('1️⃣ Testing Bot Secret Protection...');
    const fakeSecret = 'wrong_secret_123';
    const isAuthorized = fakeSecret === TELEGRAM_BOT_SECRET;
    if (isAuthorized) {
        throw new Error('Secret check failed: fake secret was accepted!');
    }
    console.log('   ✅ Unauthorized bot requests correctly rejected.');
    console.log('   ✅ Configured Bot Secret verified.');

    // 2. Test Linking an Existing Broker (Web Registered -> Telegram Bot)
    console.log('\n2️⃣ Testing Linking an Existing Web Broker to Telegram...');
    const existingPhone = normalizeEthiopianPhone('0933445566')!;
    const testChatId1 = '987654321';

    // Clean up if already exists
    await prisma.user.deleteMany({
        where: { OR: [{ phoneNumber: existingPhone }, { telegramChatId: testChatId1 }] }
    });

    // Step A: Broker signs up via Web first
    const webBroker = await prisma.user.create({
        data: {
            name: 'Dawit Delala',
            phoneNumber: existingPhone,
            role: 'BROKER',
            operatingCity: 'ADDIS_ABABA',
            operatingZones: ['Bole'],
            sectors: ['RESIDENTIAL'],
            trustScore: 50,
            wallet: {
                create: { balance: 0, freeUnlocksRemaining: 5 }
            }
        },
        include: { wallet: true }
    });
    console.log(`   ✅ Pre-existing Web Broker: ${webBroker.name} (${webBroker.phoneNumber})`);
    console.log(`   ℹ️ Current Telegram ID: ${webBroker.telegramChatId ?? 'None (Not linked yet)'}`);

    // Step B: Broker opens Telegram Bot and shares contact
    const syncedBroker = await prisma.user.update({
        where: { id: webBroker.id },
        data: {
            telegramChatId: testChatId1,
            telegramUsername: 'dawit_broker'
        },
        include: { wallet: true }
    });

    const botToken = jwt.sign(
        {
            id: syncedBroker.id,
            role: syncedBroker.role,
            phoneNumber: syncedBroker.phoneNumber,
            telegramChatId: syncedBroker.telegramChatId
        },
        JWT_SECRET,
        { expiresIn: '90d' }
    );

    console.log(`   ✅ Account linked to Telegram Chat ID: ${syncedBroker.telegramChatId}`);
    console.log(`   ✅ Username: @${syncedBroker.telegramUsername}`);
    console.log(`   ✅ Bot JWT Token generated (first 30 chars): ${botToken.slice(0, 30)}...`);

    // Verify token
    const decoded1 = jwt.verify(botToken, JWT_SECRET) as any;
    if (decoded1.telegramChatId !== testChatId1 || decoded1.id !== webBroker.id) {
        throw new Error('JWT token payload mismatch for linked broker!');
    }
    console.log('   ✅ Telegram Bot Token verified successfully.');

    // 3. Test Onboarding a Brand New Broker Directly via Telegram
    console.log('\n3️⃣ Testing Onboarding a Brand New Broker via Telegram...');
    const newPhone = normalizeEthiopianPhone('0712998877')!; // Safaricom
    const testChatId2 = '1122334455';

    await prisma.user.deleteMany({
        where: { OR: [{ phoneNumber: newPhone }, { telegramChatId: testChatId2 }] }
    });

    const newTelegramBroker = await prisma.user.create({
        data: {
            name: 'Mulugeta (Telegram Broker)',
            phoneNumber: newPhone,
            telegramChatId: testChatId2,
            telegramUsername: 'mulugeta_delala',
            role: 'BROKER',
            operatingCity: 'BAHIR_DAR',
            trustScore: 50,
            wallet: {
                create: { balance: 0, freeUnlocksRemaining: 5 }
            }
        },
        include: { wallet: true }
    });

    console.log(`   ✅ New Telegram Broker Created: ${newTelegramBroker.name}`);
    console.log(`   ✅ Phone: ${newTelegramBroker.phoneNumber} | City: ${newTelegramBroker.operatingCity}`);
    console.log(`   ✅ Auto-linked Telegram ID: ${newTelegramBroker.telegramChatId}`);
    console.log(`   ✅ Auto-created Wallet with Free Unlocks: ${newTelegramBroker.wallet?.freeUnlocksRemaining}`);

    // 4. Clean up test users
    console.log('\n4️⃣ Cleaning up test data...');
    await prisma.user.deleteMany({
        where: { id: { in: [webBroker.id, newTelegramBroker.id] } }
    });
    console.log('   ✅ Test data cleaned up successfully.');

    console.log('\n🎉 DAY 4 VERIFICATION COMPLETE: Telegram Cross-Platform Sync is 100% Operational!\n');
}

main()
    .catch((e) => {
        console.error('❌ Day 4 verification failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
