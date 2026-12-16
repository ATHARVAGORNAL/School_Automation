import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '../lib/api'
import { useAuth } from './AuthContext'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
})

const registerSchema = z.object({
  school_name: z.string().trim().min(2, 'Enter your school name.').max(200),
  school_slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens.').optional().or(z.literal('')),
  full_name: z.string().trim().min(2, 'Enter your full name.').max(200),
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(12, 'Use at least 12 characters.').max(128),
})

type LoginValues = z.infer<typeof loginSchema>
type RegisterValues = z.infer<typeof registerSchema>

function AuthFrame({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <main className="auth-page">
    <div className="auth-brand"><span className="brand-mark">S</span><span>SchoolFlow</span></div>
    <section className="auth-card">
      <p className="eyebrow">SCHOOL WORKSPACE</p>
      <h1>{title}</h1>
      <p className="auth-description">{description}</p>
      {children}
    </section>
    <p className="auth-footer">A calmer school day starts here.</p>
  </main>
}

export function LoginPage() {
  const { status, login } = useAuth()
  const navigate = useNavigate()
  const { register, handleSubmit, formState: { errors, isSubmitting }, setError, clearErrors } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) })
  if (status === 'authenticated') return <Navigate to="/app" replace />

  const submit = handleSubmit(async (values) => {
    clearErrors('root')
    try {
      await login(values)
      navigate('/app', { replace: true })
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Unable to sign in right now.'
      setError('root', { message })
    }
  })

  return <AuthFrame title="Welcome back" description="Sign in to continue to your school workspace.">
    <form className="auth-form" onSubmit={submit} noValidate>
      <label className="auth-field">Email address
        <input type="email" autoComplete="email" {...register('email')} aria-invalid={!!errors.email} />
        {errors.email && <span className="field-error">{errors.email.message}</span>}
      </label>
      <label className="auth-field">Password
        <input type="password" autoComplete="current-password" {...register('password')} aria-invalid={!!errors.password} />
        {errors.password && <span className="field-error">{errors.password.message}</span>}
      </label>
      {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
      <button className="primary-button auth-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Signing in…' : 'Sign in'} <span>→</span></button>
    </form>
    <p className="auth-switch">New to SchoolFlow? <Link to="/register">Create a school workspace</Link></p>
  </AuthFrame>
}

export function RegisterPage() {
  const { status, register: createAccount } = useAuth()
  const navigate = useNavigate()
  const { register, handleSubmit, formState: { errors, isSubmitting }, setError, clearErrors } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) })
  if (status === 'authenticated') return <Navigate to="/app" replace />

  const submit = handleSubmit(async (values) => {
    clearErrors('root')
    try {
      await createAccount({
        ...values,
        school_slug: values.school_slug || undefined,
      })
      navigate('/app', { replace: true })
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Unable to create the school workspace right now.'
      setError('root', { message })
    }
  })

  return <AuthFrame title="Create your workspace" description="Register your school and the first administrator account.">
    <form className="auth-form" onSubmit={submit} noValidate>
      <label className="auth-field">School name
        <input autoComplete="organization" {...register('school_name')} aria-invalid={!!errors.school_name} />
        {errors.school_name && <span className="field-error">{errors.school_name.message}</span>}
      </label>
      <label className="auth-field">Workspace address <span className="field-hint">Optional; generated from the school name if blank.</span>
        <input autoComplete="url" placeholder="green-valley-school" {...register('school_slug')} aria-invalid={!!errors.school_slug} />
        {errors.school_slug && <span className="field-error">{errors.school_slug.message}</span>}
      </label>
      <label className="auth-field">Administrator name
        <input autoComplete="name" {...register('full_name')} aria-invalid={!!errors.full_name} />
        {errors.full_name && <span className="field-error">{errors.full_name.message}</span>}
      </label>
      <label className="auth-field">Email address
        <input type="email" autoComplete="email" {...register('email')} aria-invalid={!!errors.email} />
        {errors.email && <span className="field-error">{errors.email.message}</span>}
      </label>
      <label className="auth-field">Password <span className="field-hint">Use at least 12 characters.</span>
        <input type="password" autoComplete="new-password" {...register('password')} aria-invalid={!!errors.password} />
        {errors.password && <span className="field-error">{errors.password.message}</span>}
      </label>
      {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
      <button className="primary-button auth-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Creating workspace…' : 'Create workspace'} <span>→</span></button>
    </form>
    <p className="auth-switch">Already have a workspace? <Link to="/login">Sign in</Link></p>
  </AuthFrame>
}
