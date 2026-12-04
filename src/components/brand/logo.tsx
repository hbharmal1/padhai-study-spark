import iconAsset from "@/assets/padhai-icon.png.asset.json";
import darkAsset from "@/assets/padhai-logo-dark.png.asset.json";
import lightAsset from "@/assets/padhai-logo-light.png.asset.json";
import { cn } from "@/lib/utils";

type LogoProps = {
  /** full: wide logo. icon: compact mark. responsive: mark on phones, wide logo from sm up. */
  variant?: "full" | "icon" | "responsive";
  className?: string;
};

/**
 * The uploaded PadhAI logo. Both theme versions are rendered and the html `dark` class picks
 * one, so it switches with the theme without a flash. The blend modes only hide each file's
 * own flat background; the artwork is untouched.
 */
export function Logo({ variant = "full", className }: LogoProps) {
  const showIcon = variant !== "full";
  const showFull = variant !== "icon";
  const fullVisibility = variant === "responsive" ? "hidden sm:block" : "block";
  return (
    <span role="img" aria-label="PadhAI" className={cn("inline-flex shrink-0 items-center", className)}>
      {showIcon ? (
        <img
          src={iconAsset.url}
          alt=""
          width={256}
          height={256}
          className={cn("size-9 object-contain", variant === "responsive" && "sm:hidden")}
        />
      ) : null}
      {showFull ? (
        <>
          <img
            src={lightAsset.url}
            alt=""
            width={714}
            height={160}
            className={cn("h-9 w-auto mix-blend-multiply dark:hidden", fullVisibility)}
          />
          <img
            src={darkAsset.url}
            alt=""
            width={718}
            height={160}
            className={cn(
              "hidden h-9 w-auto mix-blend-lighten",
              variant === "responsive" ? "dark:sm:block" : "dark:block",
            )}
          />
        </>
      ) : null}
    </span>
  );
}
