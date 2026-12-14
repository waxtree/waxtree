export const StepHeading = ({ title, subtitle }) => (
  <div className="mb-8">
    <h1 className="font-heading text-[32px] font-bold leading-[1.15] text-foreground max-sm:text-[26px]">{title}</h1>
    {subtitle && <p className="mt-3 max-w-[54ch] text-[15px] leading-7 text-muted-foreground">{subtitle}</p>}
  </div>
);
