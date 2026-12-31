'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { emailSchema } from '@/lib/email'
import { PasswordInput } from '@/components/ui/password-input'
import { PasswordRequirements } from '@/components/ui/password-requirements'
import { passwordSchema } from '@/lib/password'
import { z } from 'zod'
import { useAuth } from '@/hooks/use-auth'
import { retourConnexion, suffixeRetour } from '@/lib/retourConnexion'
import { OAuthButtons } from '@/components/patterns/oauth-buttons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Loader2, Code, Rocket, ArrowRight } from 'lucide-react'
import { BrandLogo } from '@/components/patterns/brand-logo'
import { useToast } from '@/components/ui/toast'
import { LoadingScreen } from '@/components/patterns/loading-screen'

const registerSchema = z.object({
  email: emailSchema(),
  password: passwordSchema(),
  confirmPassword: z.string(),
  firstName: z.string().min(2, 'First name must be at least 2 characters'),
  lastName: z.string().min(2, 'Last name must be at least 2 characters')
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"]
})

type RegisterFormData = z.infer<typeof registerSchema>

function RegisterForm() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [redirectToken, setRedirectToken] = useState<string | null>(null)
  const router = useRouter()
  const searchParams = useSearchParams()
  const { signUp, user, token } = useAuth()
  const { showToast } = useToast()

  const callback = searchParams.get('callback')
  const state = searchParams.get('state')
  // Vide au rendu serveur : l'origine n'y est pas connue.
  const suite = typeof window === 'undefined' ? '' : suffixeRetour(searchParams, window.location.origin)

  useEffect(() => {
    if (user && token && callback) {
      if (!success) { setSuccess(true); setRedirectToken(token) }
    } else if (user && token && !callback) {
      router.push(retourConnexion(searchParams, window.location.origin) ?? '/dashboard')
    }
  }, [user, token, callback, router, success, searchParams])

  const { register, handleSubmit, watch, formState: { errors } } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    // Les regles s'affichent pendant la frappe : attendre la soumission
    // pour les reveler oblige a decouvrir la contrainte par l'echec.
    mode: 'onChange',
  })
  const passwordValue = watch('password') ?? ''

  const getRedirectUrl = (tokenValue: string) => {
    if (!callback) return null
    const baseUrl = "vscode://nexoracoding.nexora-ai/auth"
    const params = new URLSearchParams()
    params.append('token', tokenValue)
    if (state) params.append('state', state)
    return `${baseUrl}?${params.toString()}`
  }

  const onSubmit = async (data: RegisterFormData) => {
    if (loading) return
    setLoading(true)
    setError(null)

    try {
      // Si la question reste sans reponse, on laisse s'inscrire.
      const verdict = await fetch('/api/auth/check-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: data.email }),
        signal: AbortSignal.timeout(5000),
      }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      if (verdict?.allowed === false) {
        setError('Temporary email addresses are not accepted. Please use your regular email.')
        setLoading(false)
        return
      }

      const result = await signUp({
        email: data.email, password: data.password,
        firstName: data.firstName, lastName: data.lastName
      })
      if (result.error) {
        setError(result.error); setLoading(false)
      } else {
        showToast('Account created', 'success')
        if (callback && result.token) {
          setRedirectToken(result.token)
          const redirectUrl = getRedirectUrl(result.token)
          if (redirectUrl) window.location.assign(redirectUrl)
          setSuccess(true)
        } else {
          // Plus de redirection automatique : il faut d'abord ouvrir le lien
          // recu par mail, et la personne doit avoir le temps de le lire.
          setSuccess(true)
        }
      }
    } catch {
      setError('An unexpected error occurred'); setLoading(false)
    }
  }

  if (success) {
    const finalToken = redirectToken || token
    const redirectUrl = callback && finalToken ? getRedirectUrl(finalToken) : null
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
        <div className="absolute inset-0 bg-grid pointer-events-none" />
        <div className="absolute inset-0 bg-brand-radial pointer-events-none" />
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center w-full max-w-md relative z-10"
        >
          <Card className="glass p-10">
            <motion.div
              animate={{ scale: [1, 1.05, 1], rotate: [0, 3, -3, 0] }}
              transition={{ duration: 4, repeat: Infinity }}
              className="w-20 h-20 rounded-2xl bg-primary flex items-center justify-center mx-auto mb-6 shadow-xl"
            >
              <Code className="w-10 h-10 text-primary-foreground" />
            </motion.div>
            <h1 className="text-2xl font-bold tracking-tight mb-3">
              Account created
            </h1>
            {callback && redirectUrl ? (
              <>
                <p className="text-muted-foreground mb-8 leading-relaxed">
                  Your account has been created. Click below to open VS Code.
                </p>
                <div className="space-y-3">
                  <a
                    href={redirectUrl}
                    className="w-full group transition-all flex items-center justify-center no-underline"
                  >
                    <Button variant="outline" className="w-full font-semibold py-3.5 rounded-xl text-sm">
                      Open VS Code
                      <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </Button>
                  </a>
                  <Button variant="ghost" onClick={() => router.push('/dashboard')} className="w-full text-muted-foreground hover:text-foreground">
                    Go to the web dashboard
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-muted-foreground mb-8 leading-relaxed">
                  We sent a confirmation link to your email. Open it to activate your
                  account, then sign in. Check your spam folder if you don&apos;t see it.
                </p>
                <Button variant="outline" onClick={() => router.push(`/auth/login${suite}`)} className="w-full font-semibold py-3.5 rounded-xl text-sm">
                  Go to sign-in
                </Button>
              </>
            )}
          </Card>
        </motion.div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-grid pointer-events-none" />
      <div className="absolute inset-0 bg-brand-radial pointer-events-none" />

      <div className="relative z-10 w-full max-w-md">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <Card className="glass">
            <CardHeader className="text-center space-y-5 pt-10">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.15, type: "spring" }}
                className="flex justify-center"
              >
                <BrandLogo size={56} />
              </motion.div>
              <div className="space-y-1.5">
                <CardTitle className="text-2xl font-bold tracking-tight">
                  Join <span className="gradient-text">Nexora</span>
                </CardTitle>
                <CardDescription className="text-muted-foreground">
                  Create your account and transform the way you build
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="space-y-5 p-8 pt-4">
              {error && (
                <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
                  <Alert variant="destructive" className="bg-red-500/10 border-red-500/20 text-red-400 rounded-xl">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                </motion.div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="firstName" className="text-sm ml-0.5">First name</Label>
                    <Input id="firstName" placeholder="Jane" autoComplete="given-name" {...register('firstName')}
                      className="bg-card border-border/50 text-foreground placeholder:text-muted-foreground/50 focus:border-foreground/30 h-11 rounded-xl transition-all" />
                    {errors.firstName && <p className="text-red-400 text-xs ml-1">{errors.firstName.message}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lastName" className="text-sm ml-0.5">Last name</Label>
                    <Input id="lastName" placeholder="Doe" autoComplete="family-name" {...register('lastName')}
                      className="bg-card border-border/50 text-foreground placeholder:text-muted-foreground/50 focus:border-foreground/30 h-11 rounded-xl transition-all" />
                    {errors.lastName && <p className="text-red-400 text-xs ml-1">{errors.lastName.message}</p>}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email" className="text-sm ml-0.5">Email</Label>
                  <Input id="email" type="email" placeholder="you@example.com" autoComplete="email" {...register('email')}
                    className="bg-card border-border/50 text-foreground placeholder:text-muted-foreground/50 focus:border-foreground/30 h-11 rounded-xl transition-all" />
                  {errors.email && <p className="text-red-400 text-xs ml-1">{errors.email.message}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password" className="text-sm ml-0.5">Password</Label>
                  <PasswordInput id="password" autoComplete="new-password" {...register('password')}
                    className="bg-card border-border/50 text-foreground placeholder:text-muted-foreground/50 focus:border-foreground/30 h-11 rounded-xl transition-all" />
                  <PasswordRequirements value={passwordValue} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmPassword" className="text-sm ml-0.5">Confirm password</Label>
                  <PasswordInput id="confirmPassword" placeholder="Re-enter your password" autoComplete="new-password" {...register('confirmPassword')}
                    className="bg-card border-border/50 text-foreground placeholder:text-muted-foreground/50 focus:border-foreground/30 h-11 rounded-xl transition-all" />
                  {errors.confirmPassword && <p className="text-red-400 text-xs ml-1">{errors.confirmPassword.message}</p>}
                </div>

                <Button type="submit" disabled={loading}
                  variant="outline"
                  className="w-full font-semibold h-11 rounded-xl transition-all hover:scale-[1.01] active:scale-[0.99]">
                  {loading ? (
                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Inscription...</>
                  ) : (
                    <><Rocket className="mr-2 h-4 w-4" />Create my account</>
                  )}
                </Button>
              </form>

              {/* Avec un fournisseur, s'inscrire et se connecter sont le
                  meme geste : le bouton est donc identique des deux
                  cotes, et un visiteur sans compte en obtient un. */}
              <OAuthButtons onError={(m) => setError(m || null)} />

              <div className="text-center pt-1">
                <p className="text-sm text-muted-foreground">
                  Already have an account?{' '}
                  <Link href={`/auth/login${callback ? `?callback=${encodeURIComponent(callback)}` : suite}`}
                    className="text-foreground/70 hover:text-foreground transition-colors font-medium">
                    Sign in
                  </Link>
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  )
}

export default function RegisterPage() {
  return (
    <Suspense fallback={
      <LoadingScreen message="Loading…" />
    }>
      <RegisterForm />
    </Suspense>
  )
}
