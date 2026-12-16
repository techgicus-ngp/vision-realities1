
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from '../context/SessionContext';
import { signIn } from '../services/authService';
import { useToast } from '../components/Toast';
import { BRAND } from '../constants';
import { IconEmail, IconEye, IconEyeOff, IconLock, IconPersonAdd } from '../icons';

const LOGO_SRC = BRAND.logoMark;

export default function LoginScreen() {
  const { setUser } = useSession();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [shake, setShake] = useState(false);

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  async function onSubmit(e) {
    e.preventDefault();
    const errs = {};
    if (!email) errs.email = 'Enter your email address';
    if (!password) errs.password = 'Enter your password';
    setErrors(errs);
    if (Object.keys(errs).length) return triggerShake();

    setLoading(true);
    try {
      setUser(await signIn(email, password));
    } catch (err) {
      triggerShake();
      toast(err.message.replace('Exception: ', ''), { error: true });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="li-login-page">
      <main className="li-login-panel">
        <div className={`li-login-stack ${shake ? 'shake' : ''}`}>
          <div className="li-login-logo pop-in">
            <img src={LOGO_SRC} alt={`${BRAND.name} logo`} />
          </div>

          <form className="li-login-card" onSubmit={onSubmit} noValidate>
            <div className="li-login-head">
              <h1 className="li-login-title">Sign in</h1>
              <p className="li-login-sub">Use your associate account to open layout maps.</p>
            </div>

            <div className="li-login-fields">
              <div className="li-field-group">
                <label className="li-field-label" htmlFor="login-email">Email address</label>
                <div className={`li-login-field ${errors.email ? 'has-error' : ''}`}>
                  <IconEmail size={20} />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? 'login-email-err' : undefined}
                  />
                </div>
                {errors.email && (
                  <div className="field-error" id="login-email-err" role="alert">{errors.email}</div>
                )}
              </div>

              <div className="li-field-group">
                <label className="li-field-label" htmlFor="login-password">Password</label>
                <div className={`li-login-field ${errors.password ? 'has-error' : ''}`}>
                  <IconLock size={20} />
                  <input
                    id="login-password"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? 'login-pass-err' : undefined}
                  />
                  <button
                    type="button"
                    className="field-suffix"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                  >
                    {showPass ? <IconEyeOff size={20} /> : <IconEye size={20} />}
                  </button>
                </div>
                {errors.password && (
                  <div className="field-error" id="login-pass-err" role="alert">{errors.password}</div>
                )}
              </div>
            </div>

            <button className="li-login-btn" type="submit" disabled={loading}>
              {loading ? <span className="btn-spinner" aria-label="Signing in" /> : 'Sign in'}
            </button>
          </form>

          <Link to="/register" className="li-register-link">
            <IconPersonAdd size={16} />
            <span>New employee? <strong>Register here</strong></span>
          </Link>
        </div>
      </main>
    </div>
  );
}
