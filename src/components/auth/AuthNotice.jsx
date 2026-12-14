import { AUTH_MOTION, useAuthMotion } from '@/lib/useAuthMotion';

// Status panel of the auth screens ("Check your email", "Password updated"…): a
// swaying leaf, a title, a note, and the screen's own follow-up links.
export const AuthNotice = ({ title, note, className = 'mt-[30px]', children }) => {
  const leafRef = useAuthMotion(AUTH_MOTION.sway);
  return (
    <div role="status" className={`flex w-full flex-col items-center gap-4 text-center ${className}`}>
      <img ref={leafRef} src="/auth/kit/leaf-new.png" alt="" className="w-24 origin-bottom" />
      <div className="text-[26px] font-bold leading-[1.1] text-[#0f4d33]">{title}</div>
      <div className="max-w-[290px] text-[15px] leading-[1.6] text-pretty text-[#165e40]">{note}</div>
      <div className="flex flex-wrap justify-center gap-[18px]">{children}</div>
    </div>
  );
};
