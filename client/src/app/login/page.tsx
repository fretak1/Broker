"use client";

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/common/Logo';
import { SocialButtons } from '@/components/auth/SocialButtons';


import { useRouter } from 'next/navigation';
import { useUserStore } from '@/store/useUserStore';
import { toast } from 'sonner';
import { useTranslation } from '@/contexts/LanguageContext';

export default function LoginPage() {
    const router = useRouter();
    const { t } = useTranslation();
    const [showPassword, setShowPassword] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const { login, isLoading } = useUserStore();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await login(email, password);
            toast.success(t('auth.login.success'));

            // Get the user from store after login
            const user = useUserStore.getState().currentUser;
            if (user?.role === 'CUSTOMER') {
                router.replace('/');
            } else {
                router.replace('/dashboard');
            }
        } catch (error: any) {
            console.error('Login error:', error);
            if (error.message.includes('not verified')) {
                toast.error(t('auth.login.notVerified'));
            } else {
                toast.error(error.message || t('auth.login.failed'));
            }
        }
    };






    return (
        <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="min-h-screen bg-gradient-to-br from-muted/30 via-background to-muted/20 flex items-center justify-center p-4 overflow-x-hidden"
        >
            <div className="w-full max-w-md">
                {/* Login Form Card */}
                <div className="bg-card rounded-3xl shadow-2xl border border-border flex flex-col justify-center p-6 sm:p-10 space-y-5">
                    {/* Logo and Title */}
                    <div className="text-center space-y-3">

                        <div className="flex items-center justify-center mb-6">
                            <Link href="/" className="transition-transform hover:scale-105 active:scale-95">
                                <Logo className="h-12 w-auto" />
                            </Link>
                        </div>
                        <div className="space-y-1">
                            <h1 className="text-3xl font-bold text-foreground tracking-tight">
                                {t('auth.login.welcomeBack')}
                            </h1>
                            <p className="text-muted-foreground text-sm font-medium">
                                {t('auth.login.subtitle')}
                            </p>
                        </div>
                    </div>



                    {/* Login Form */}
                    <form className="space-y-4" onSubmit={handleSubmit}>
                        <div className="space-y-1.5">
                            <Label htmlFor="email" className="text-xs font-bold uppercase tracking-wider text-muted-foreground ml-1">{t('auth.login.emailAddress')}</Label>
                            <Input
                                id="email"
                                type="email"
                                placeholder={t('auth.login.emailPlaceholder')}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="h-11 rounded-xl border-border bg-muted/20 focus:bg-background transition-all"
                                required
                            />
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between ml-1">
                                <Label htmlFor="password" className="text-xs font-bold tracking-wider text-muted-foreground">{t('auth.login.password')}</Label>
                                <Link
                                    href="/forgot-password"
                                    className="text-xs font-bold text-primary hover:text-primary/80 transition-colors"
                                >
                                    {t('auth.login.forgot')}
                                </Link>
                            </div>
                            <div className="relative">
                                <Input
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="h-11 rounded-xl border-border bg-muted/20 focus:bg-background transition-all pr-12"
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1"
                                >
                                    {showPassword ? (
                                        <EyeOff className="w-4 h-4" />
                                    ) : (
                                        <Eye className="w-4 h-4" />
                                    )}
                                </button>
                            </div>
                        </div>

                        <Button
                            type="submit"
                            disabled={isLoading}
                            className="w-full h-11 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-base shadow-lg shadow-primary/20 transition-all hover:scale-[1.01] active:scale-[0.99]"
                        >
                            {isLoading ? t('auth.login.signingIn') : t('auth.login.signIn')}
                        </Button>
                    </form>

                    {/* Divider */}


                    {/* Social Login */}
                    <SocialButtons />

                    {/* Sign Up Link */}
                    <div className="text-center">
                        <p className="text-muted-foreground text-xs font-bold uppercase tracking-wider">
                            {t('auth.login.newHere')}{' '}
                            <Link
                                href="/signup"
                                className="text-primary hover:text-primary/80 transition-colors ml-1"
                            >
                                {t('auth.login.joinNow')}
                            </Link>
                        </p>
                    </div>


                </div>
            </div>
        </motion.div>
    );
}
