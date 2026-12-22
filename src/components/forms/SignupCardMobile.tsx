import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '../ui/Button';
import { ShineButton } from '../ui/ShineButton';
import { Input } from '../ui/Input';
import { Apple, ChevronDown, Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import { useAuth } from '../../hooks/useAuth';
import { getRoleFromToken } from '../../utils/session';
import { useRegisterOtp, RegisterOtpFormBar } from './RegisterOtpStep';
import { useMonthlyOrderOptions, commitmentPlanOf } from '../../services/monthlyOrderOptions';
import { errorText } from '../../utils/errorText';

const formSchema = z.object({
  fullname: z.string().min(2, 'Full name is required'),
  email: z.string().email('Invalid email address'),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
  company: z.string().min(2, 'Company name is required'),
  monthlyOrders: z.string().min(1, 'Please select monthly orders'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmedPassword: z.string().min(8, 'Please confirm your password'),
  checked: z.boolean().refine(v => v === true, 'You must accept the terms'),
}).refine(data => data.password === data.confirmedPassword, {
  message: 'Passwords do not match',
  path: ['confirmedPassword'],
});

type FormData = z.infer<typeof formSchema>;

interface SignupCardMobileProps {
  onBack?: () => void;
}

export function SignupCardMobile({ onBack }: SignupCardMobileProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [serverError, setServerError] = useState<string | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Code from a sales person or another seller (pre-filled from a ?ref= link, or typed in)
  const [referralCode, setReferralCode] = useState(() => searchParams.get('ref') || searchParams.get('code') || '');
  const [showReferral, setShowReferral] = useState(() => !!referralCode);
  const { login } = useAuth();
  const registerOtp = useRegisterOtp();
  // Monthly Orders = the shipment commitment (plan ranges from the company's settings)
  const monthlyOrderOptions = useMonthlyOrderOptions();

  const { register, handleSubmit, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      checked: false,
      // Prefilled from the landing hero's phone field
      phone: (() => { try { return sessionStorage.getItem('qp_signup_phone') || ''; } catch { return ''; } })(),
    },
  });

  const onSubmit = async (data: FormData) => {
    setStatus('loading');
    setServerError(null);
    try {
      // Company asks for OTP at registration: verify email + mobile first (closed = stay on the form)
      const otpTokens = await registerOtp.verify(data.email, data.phone);
      if (!otpTokens) { setStatus('idle'); return; }
      const response = await apiClient.post('/external/register', {
        ...otpTokens,
        fullname: data.fullname,
        email: data.email,
        phoneNumber: data.phone,
        company: data.company,
        monthlyOrders: data.monthlyOrders,
        commitmentPlan: commitmentPlanOf(monthlyOrderOptions, data.monthlyOrders),
        password: data.password,
        confirmedPassword: data.confirmedPassword,
        checked: data.checked,
        referralCode: referralCode.trim() || undefined,
      });

      if (!response.data.success) throw new Error(response.data.message || 'Registration failed');

      const token = typeof response.data.data === 'string'
        ? response.data.data
        : (response.data.token || response.data.data?.token);

      if (!token) throw new Error('Token not found in the server response');

      login(token);
      setStatus('success');
      const role = getRoleFromToken(token);
      navigate(role === 'admin' ? '/admin/dashboard' : '/user/dashboard', { replace: true });
    } catch (err: any) {
      setStatus('error');
      setServerError(errorText(err, 'An unexpected error occurred.'));
    }
  };

  return (
    <div className="bg-white px-4 py-5 rounded-2xl shadow-2xl shadow-black/10">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#00A86B] transition-colors mb-3 font-sans"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
          Back
        </button>
      )}

      <div className="text-center mb-4">
        <h2 className="text-[18px] font-bold text-[#0F172A] font-sans">Create an account</h2>
        <p className="text-[#64748B] text-[12.5px] mt-0.5 font-sans">Sign up in less than 2 minutes.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-[#475569] mb-1 font-sans">Full Name<span className="text-red-500">*</span></label>
          <Input placeholder="Enter your full name" className="h-10 bg-transparent border-[#E2E8F0] text-sm focus-visible:ring-[#00A86B] !rounded-full !px-5 focus-visible:!ring-offset-0 focus-visible:!ring-4 focus-visible:!ring-[#00A86B]/15 focus-visible:border-[#00A86B]" {...register('fullname')} error={errors.fullname?.message} />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#475569] mb-1 font-sans">Email<span className="text-red-500">*</span></label>
          <Input type="email" placeholder="abc@gmail.com" className="h-10 bg-transparent border-[#E2E8F0] text-sm focus-visible:ring-[#00A86B] !rounded-full !px-5 focus-visible:!ring-offset-0 focus-visible:!ring-4 focus-visible:!ring-[#00A86B]/15 focus-visible:border-[#00A86B]" {...register('email')} error={errors.email?.message} />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#475569] mb-1 font-sans">Phone Number<span className="text-red-500">*</span></label>
          <div className="flex">
            <div className="flex items-center border border-r-0 border-[#E2E8F0] rounded-l-full pl-4 pr-2 bg-transparent text-sm text-[#475569] font-sans">
              +91 <ChevronDown className="w-3 h-3 ml-1" />
            </div>
            <Input type="tel" inputMode="numeric" maxLength={10} placeholder="9876543210" className="h-10 !rounded-l-none !rounded-r-full !pl-3 !pr-5 focus-visible:!ring-offset-0 focus-visible:!ring-4 focus-visible:!ring-[#00A86B]/15 focus-visible:border-[#00A86B] bg-transparent border-[#E2E8F0] text-sm focus-visible:ring-[#00A86B]" {...register('phone')} error={errors.phone?.message} />
          </div>
        </div>
        <RegisterOtpFormBar otp={registerOtp} email={watch('email')} phone={watch('phone')} />

        <div className="grid grid-cols-2 gap-2.5">
        <div className="min-w-0">
          <label className="block text-xs font-semibold text-[#475569] mb-1 font-sans">Company Name<span className="text-red-500">*</span></label>
          <Input placeholder="Your company name" className="h-10 bg-transparent border-[#E2E8F0] text-sm focus-visible:ring-[#00A86B] !rounded-full !px-5 focus-visible:!ring-offset-0 focus-visible:!ring-4 focus-visible:!ring-[#00A86B]/15 focus-visible:border-[#00A86B]" {...register('company')} error={errors.company?.message} />
        </div>

        <div className="min-w-0">
          <label className="block text-xs font-semibold text-[#475569] mb-1 font-sans">Monthly Orders<span className="text-red-500">*</span></label>
          <select
            {...register('monthlyOrders')}
            className="h-10 w-full rounded-full border border-[#E2E8F0] bg-transparent px-5 text-sm text-[#0F172A] focus:outline-none focus:border-[#00A86B] focus:ring-1 focus:ring-[#00A86B] font-sans"
          >
            <option value="">Select range</option>
            {monthlyOrderOptions.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          {errors.monthlyOrders && <p className="mt-1 text-xs text-red-500 font-sans">{errors.monthlyOrders.message}</p>}
        </div>
        </div>

        {!showReferral ? (
          <button type="button" onClick={() => setShowReferral(true)} className="text-[12px] font-semibold text-[#00A86B] font-sans">+ Have a referral code?</button>
        ) : (
        <div>
          <label className="block text-xs font-semibold text-[#475569] mb-1 font-sans">Referral code <span className="font-normal text-[#94A3B8]">(optional)</span></label>
          <Input value={referralCode} onChange={e => setReferralCode(e.target.value.toUpperCase())} placeholder="e.g. SPAB12CD" autoComplete="off" className="h-10 bg-transparent border-[#E2E8F0] text-sm uppercase focus-visible:ring-[#00A86B]" />
        </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
        <div className="min-w-0">
          <label className="block text-xs font-semibold text-[#475569] mb-1 font-sans">Password<span className="text-red-500">*</span></label>
          <div className="relative">
            <Input type={showPassword ? 'text' : 'password'} placeholder="Min. 8 characters" className="h-10 bg-transparent border-[#E2E8F0] text-sm pr-12 focus-visible:ring-[#00A86B] !rounded-full !px-5 focus-visible:!ring-offset-0 focus-visible:!ring-4 focus-visible:!ring-[#00A86B]/15 focus-visible:border-[#00A86B] !pr-12" {...register('password')} error={errors.password?.message} />
            <button type="button" onClick={() => setShowPassword(p => !p)} className="absolute right-4 top-3 text-[#94A3B8] hover:text-[#475569]">
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="min-w-0">
          <label className="block text-xs font-semibold text-[#475569] mb-1 font-sans">Confirm Password<span className="text-red-500">*</span></label>
          <div className="relative">
            <Input type={showConfirm ? 'text' : 'password'} placeholder="Re-enter" className="h-10 bg-transparent border-[#E2E8F0] text-sm pr-12 focus-visible:ring-[#00A86B] !rounded-full !px-5 focus-visible:!ring-offset-0 focus-visible:!ring-4 focus-visible:!ring-[#00A86B]/15 focus-visible:border-[#00A86B] !pr-12" {...register('confirmedPassword')} error={errors.confirmedPassword?.message} />
            <button type="button" onClick={() => setShowConfirm(p => !p)} className="absolute right-4 top-3 text-[#94A3B8] hover:text-[#475569]">
              {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
        </div>

        <div className="flex items-start gap-2">
          <input
            type="checkbox"
            id="terms-mobile"
            {...register('checked')}
            className="mt-0.5 h-4 w-4 rounded border-[#E2E8F0] accent-[#00A86B] cursor-pointer"
          />
          <label htmlFor="terms-mobile" className="text-xs text-[#475569] font-sans cursor-pointer">
            I agree to the{' '}
            <Link to="/merchant-agreement" target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="text-[#00A86B] font-semibold hover:underline">Merchant Agreement</Link>,{' '}
            <Link to="/terms-and-conditions" target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="text-[#00A86B] font-semibold hover:underline">Terms of Service</Link> and{' '}
            <Link to="/privacy-policy" target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="text-[#00A86B] font-semibold hover:underline">Privacy Policy</Link>
          </label>
        </div>
        {errors.checked && <p className="text-xs text-red-500 font-sans -mt-2">{errors.checked.message}</p>}

        {status === 'error' && (
          <div className="flex items-start gap-2 p-3 bg-red-50 text-red-600 rounded-xl text-xs font-medium font-sans">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        {status === 'success' && (
          <div className="flex items-start gap-2 p-3 bg-[#10B981]/10 text-[#00A86B] rounded-xl text-xs font-medium font-sans">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>Account created! Redirecting...</span>
          </div>
        )}

        <ShineButton
          type="submit"
          className="inline-flex items-center justify-center whitespace-nowrap w-full h-11 bg-[#00A86B] hover:bg-[#009B63] text-white text-[15px] font-semibold rounded-full shadow-[0_10px_24px_-12px_rgba(0,168,107,0.9)] transition-colors disabled:opacity-50 disabled:pointer-events-none cursor-pointer font-sans"
          disabled={status === 'loading' || status === 'success'}
        >
          {status === 'loading' ? (
            <div className="flex items-center gap-2">
              <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Creating account...
            </div>
          ) : 'Sign up'}
        </ShineButton>
      </form>

      {/* Google/Apple sign-up disabled per request
      <div className="grid grid-cols-1 gap-3 mt-5">
        <Button variant="outline" className="w-full h-10 border-[#E2E8F0] text-xs font-semibold text-[#475569] font-sans">
          <svg className="w-4 h-4 mr-2" viewBox="0 0 24 24">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
          </svg>
          Sign up with Google
        </Button>
        <Button variant="outline" className="w-full h-10 border-[#E2E8F0] text-xs font-semibold text-[#475569] font-sans">
          <Apple className="w-4 h-4 mr-2" />
          Sign up with Apple
        </Button>
      </div>
      */}

      <div className="text-center mt-4">
        <p className="text-xs text-[#64748B] font-sans">
          Already have an account? <Link to="/login" className="text-[#00A86B] font-semibold hover:underline">Log in</Link>
        </p>
      </div>
      {registerOtp.dialog}
    </div>
  );
}
