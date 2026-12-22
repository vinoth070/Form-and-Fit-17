import { useState } from 'react';
import { useStore } from '../context/StoreContext';

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account already exists with this email. Please sign in.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before completing.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled yet in Firebase Console. Please use Google Sign-In or enable Email/Password under Firebase Console > Authentication > Sign-in method.';
  }
  return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
}

export function AuthPanel({ onSuccess }: { onSuccess?: () => void }) {
  const { signInGoogle, signInEmail, signUpEmail, resetPassword } = useStore();
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await signInGoogle();
      onSuccess?.();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === 'signin') {
        await signInEmail(email, password);
        onSuccess?.();
      } else if (mode === 'signup') {
        await signUpEmail(name, email, password);
        setNotice('Account created. Check your inbox to verify your email address.');
        onSuccess?.();
      } else {
        await resetPassword(email);
        setNotice('Password reset instructions sent to your email if an account exists.');
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    'mt-1.5 h-11 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3.5 text-[13.5px] text-[#f3ede2] outline-none focus:border-[#d8c39a]';

  return (
    <div className="border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-6 sm:p-8">
      <div className="text-center">
        <p className="m-0 text-[10px] font-medium uppercase tracking-[0.26em] text-[#d8c39a]">
          FORM &amp; FIT — MEN&apos;S WEAR
        </p>
        <h2 className="mt-2 font-display text-[28px] font-normal text-[#f3ede2]">
          {mode === 'signin'
            ? 'Continue to FORM & FIT'
            : mode === 'signup'
            ? 'Create Customer Account'
            : 'Reset Password'}
        </h2>
      </div>

      <button
        type="button"
        disabled={loading}
        onClick={handleGoogle}
        className="mt-6 flex h-12 w-full cursor-pointer items-center justify-center gap-3 border border-[rgba(243,237,226,0.28)] bg-[#16161b] text-[13px] font-medium text-[#f3ede2] transition-colors hover:border-[#d8c39a] disabled:opacity-50"
      >
        <span>Continue with Google</span>
      </button>

      <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.16em] text-[#7f786b]">
        <span className="h-px flex-1 bg-[rgba(243,237,226,0.12)]" />
        <span>or email</span>
        <span className="h-px flex-1 bg-[rgba(243,237,226,0.12)]" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'signup' && (
          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Full Name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
        )}
        <div>
          <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Email Address</label>
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </div>
        {mode !== 'reset' && (
          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Password</label>
            <input required type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
          </div>
        )}

        {error && (
          <p role="alert" className="border border-rose-500/40 bg-rose-500/12 px-3.5 py-2.5 text-[12.5px] text-rose-200">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="border border-emerald-500/40 bg-emerald-500/12 px-3.5 py-2.5 text-[12.5px] text-emerald-200">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn-champagne inline-flex h-11 w-full cursor-pointer items-center justify-center text-[12px] font-semibold uppercase tracking-[0.14em] disabled:opacity-50"
        >
          {loading
            ? 'Please wait...'
            : mode === 'signin'
            ? 'Sign In'
            : mode === 'signup'
            ? 'Create Account'
            : 'Send Reset Link'}
        </button>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#a69e90]">
        {mode === 'signin' ? (
          <>
            <button type="button" onClick={() => setMode('signup')} className="cursor-pointer border-0 bg-transparent p-0 text-[#d8c39a] hover:underline">
              Create an account
            </button>
            <button type="button" onClick={() => setMode('reset')} className="cursor-pointer border-0 bg-transparent p-0 hover:text-[#f3ede2]">
              Forgot password?
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setMode('signin')} className="cursor-pointer border-0 bg-transparent p-0 text-[#d8c39a] hover:underline">
            Back to Sign In
          </button>
        )}
      </div>
    </div>
  );
}
