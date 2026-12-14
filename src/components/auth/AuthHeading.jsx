// "Waxtree" wordmark + the screen's title, at the top of every auth frame.
// Title sizes follow the mockups: 32px on Log in, 30px for the longer
// titles (Create your account, Reset your password).
const TITLE_SIZES = {
  large: 'mt-3.5 text-[32px] leading-none',
  medium: 'mt-3.5 text-[30px] leading-none',
  tall: 'mt-3 text-[30px] leading-[1.05]',
};

export const AuthHeading = ({ title, size = 'large' }) => (
  <>
    <div className="text-[62px] font-bold leading-[.88] tracking-[-1px] text-[#0f4d33]">Waxtree</div>
    <h1 className={`text-center font-bold text-[#0f4d33] ${TITLE_SIZES[size]}`}>{title}</h1>
  </>
);
