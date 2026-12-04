import { cn } from "@/lib/utils";

type LogoProps = {
  /** full: text logo. icon: mark. responsive: shows icon on <md, full logo on >=md */
  variant?: "full" | "icon" | "responsive";
  className?: string;
  size?: "nav" | "auth" | "footer";
};

export function Logo({ variant = "full", className, size = "nav" }: LogoProps) {
  // Height based on size prop
  const heightMap: Record<string, number> = { nav: 56, auth: 64, footer: 40 };
  const height = heightMap[size] || 56;
  // Tailwind height class
  const hClass = size === "nav" ? "h-14" : size === "auth" ? "h-16" : "h-10";

  // Determine what to show based on variant and screen width
  // For SSR, default to showing full logo on desktop
  const isClient = typeof window !== "undefined";
  const isMdAndAbove = isClient ? window.innerWidth >= 768 : true;

  const showFull = variant === "full" || (variant === "responsive" && isMdAndAbove);
  const showIcon = variant === "icon" || (variant === "responsive" && !isMdAndAbove);

  return (
    <span role="img" aria-label="PadhAI" className={cn("inline-flex shrink-0 items-center", className)}>
      {showFull ? (
        <>
          <img
            src="/light1.png"
            alt=""
            height={height}
            width="auto"
            className={cn(hClass, "w-auto object-contain mix-blend-multiply dark:hidden", variant === "responsive" && "md:block")}
          />
          <img
            src="/dark1.png"
            alt=""
            height={height}
            width="auto"
            className={cn("hidden h-14 w-auto object-contain mix-blend-lighten dark:block", variant === "responsive" && "md:dark:block")}
          />
        </>
      ) : null}
      {showIcon ? (
        <img
          src="/icon.png"
          alt="PadhAI"
          height={height}
          width="auto"
          className={cn(hClass, "w-auto object-contain", variant === "responsive" && "md:hidden")}
        />
      ) : null}
    </span>
  );
}