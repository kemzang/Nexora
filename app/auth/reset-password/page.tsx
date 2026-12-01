'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { PasswordInput } from '@/components/ui/password-input'
import { PasswordRequirements } from '@/components/ui/password-requirements'
import { passwordSchema } from '@/lib/password'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Loader2, Lock, CheckCircle } from 'lucide-react'
import { BrandLogo } from '@/components/patterns/brand-logo'
import { useToast } from '@/components/ui/toast'

const schema = z.object({
  password: passwordSchema(),
  confirmPassword: z.string(),
}).refine(d => d.password === d.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
})

type FormData = z.infer<typeof schema>

export default function ResetPasswordPage() {
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sessionReady, setSessionReady] = useState(false)
  const router = useRouter()
  const { showToast } = useToast()

  const { register, handleSubmit, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    mode: 'onChange',
  })
  const passwordValue = watch('password') ?? ''

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setSessionReady(true)
    })
    supabase.auth.getSession().then(({ data }) => { if (data.session) setSessionReady(true) })
    return () => subscription.unsubscribe()
  }, [])

  const onSubmit = async (data: FormData) => {
    setLoading(true); setError(null)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: data.password })
      if (updateError) { setError(updateError.message); showToast('Reset failed.', 'error') }
      else { setSuccess(true); showToast('Password updated', 'success'); setTimeout(() => router.push('/auth/login'), 3000) }
    } catch { setError('Something went wrong.') }
    finally { setLoading(false) }
  }

  if (success) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-8 h-8 text-emerald-400" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight mb-3">Password updated</h1>
          <p className="text-muted-foreground mb-8">Redirecting to sign-in…</p>
          <div className="flex justify-center">
            <div className="w-6 h-6 border-2 border-foreground/30 border-t-transparent rounded-full animate-spin" />
          </div>
        </motion.div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-grid pointer-events-none" />
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-foreground/[0.02] blur-[120px] rounded-full" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-foreground/[0.02] blur-[120px] rounded-full" />

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="relative z-10 w-full max-w-md">
        <Card className="glass">
          <CardHeader className="text-center space-y-5 pt-10">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.15, type: "spring" }} className="flex justify-center">
              <BrandLogo size={56} />
            </motion.div>
            <div className="space-y-1.5">
              <CardTitle className="text-2xl font-bold tracking-tight">New password</CardTitle>
              <CardDescription className="text-muted-foreground">Choose a secure password</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 p-8 pt-4">
            {!sessionReady && (
              <Alert className="bg-warning-surface border-warning-border text-warning rounded-xl">
                <AlertDescription>Checking the link… If nothing happens, it may have expired.</AlertDescription>
              </Alert>
            )}
            {error && (
              <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
                <Alert variant="destructive" className="bg-red-500/10 border-red-500/20 text-red-400 rounded-xl">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              </motion.div>
            )}
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="password" className="text-sm ml-0.5">New password</Label>
                <PasswordInput id="password" placeholder="Enter your new password" {...register('password')}
                  className="bg-card border-border/50 text-foreground placeholder:text-muted-foreground/50 focus:border-foreground/30 h-11 rounded-xl transition-all" />
                <PasswordRequirements value={passwordValue} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword" className="text-sm ml-0.5">Confirm</Label>
                <PasswordInput id="confirmPassword" placeholder="Re-enter your new password" {...register('confirmPassword')}
                  className="bg-card border-border/50 text-foreground placeholder:text-muted-foreground/50 focus:border-foreground/30 h-11 rounded-xl transition-all" />
                {errors.confirmPassword && <p className="text-red-400 text-xs ml-1">{errors.confirmPassword.message}</p>}
              </div>
              <Button type="submit" disabled={loading || !sessionReady}
                variant="outline"
                className="w-full font-semibold h-11 rounded-xl">
                {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Updating…</> : <><Lock className="mr-2 h-4 w-4" />Update</>}
              </Button>
            </form>
            <div className="text-center pt-1">
              <Link href="/auth/login" className="text-sm text-foreground/70 hover:text-foreground transition-colors font-medium">
                Back to sign-in
              </Link>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  )
}
