import { passwordScore, strengthBarColor } from '@/lib/authUi';

// Four bars + a label ("Weak" … "Deep roots") under a new-password field.
export const StrengthMeter = ({ password }) => {
  const { score, label } = passwordScore(password);
  return (
    <div className="mt-2.5 flex w-full items-center gap-3">
      <div className="flex flex-1 gap-[5px]" aria-hidden="true">
        {[0, 1, 2, 3].map(index => (
          <span key={index} className={`h-[5px] flex-1 rounded-[3px] transition-colors duration-200 ${index < score ? strengthBarColor(score) : 'bg-[rgba(15,77,51,.16)]'}`} />
        ))}
      </div>
      <span aria-live="polite" className="min-w-[104px] text-right text-[13px] text-[#165e40]">{label && <><span className="sr-only">Password strength: </span>{label}</>}</span>
    </div>
  );
};
