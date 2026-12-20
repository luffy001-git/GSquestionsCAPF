import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/src/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center cursor-pointer justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#254D34] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-[#254D34] text-white hover:bg-[#1C3C28]',
        destructive: 'bg-[#864427] text-white hover:bg-[#6E361E]',
        cool: 'border border-b-2 border-[#163120]/50 bg-gradient-to-t from-[#254D34] to-[#2F6142] text-white shadow-md ring-1 ring-inset ring-white/25 transition-[filter] duration-200 hover:brightness-110 active:brightness-95',
        outline:
          'border border-[#E6E2DA] bg-white/90 text-[#23211E] hover:bg-[#F3F1EC]',
        secondary:
          'bg-[#F3F1EC] text-[#23211E] hover:bg-[#E6E2DA]',
        ghost: 'hover:bg-black/5 text-[#23211E]',
        link: 'text-[#254D34] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-md px-3 text-xs',
        lg: 'h-10 rounded-md px-8',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

const liquidbuttonVariants = cva(
  'relative isolate inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer font-semibold outline-none select-none touch-manipulation transition-[transform,filter,box-shadow] duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*="size-"])]:size-4 shrink-0 [&_svg]:shrink-0 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#254D34] active:scale-[0.985] hover:brightness-[1.06]',
  {
    variants: {
      variant: {
        default:
          'text-white bg-gradient-to-b from-[#2E6241]/88 via-[#254D34]/90 to-[#1B3B27]/94 border border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.22),0_10px_24px_-10px_rgba(17,41,26,0.52)]',
        lightGlass:
          'text-[#14301F] bg-gradient-to-b from-white/82 via-[#EFF5F0]/76 to-[#DCEADF]/80 border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),inset_0_-1px_0_rgba(37,77,52,0.14),0_8px_22px_-10px_rgba(35,33,30,0.24)]',
        darkGlass:
          'text-[#FAF3F4] bg-gradient-to-b from-white/20 via-[#1C1620]/66 to-[#140F17]/78 border border-white/28 shadow-[inset_0_1px_0_rgba(255,255,255,0.38),inset_0_-1px_0_rgba(255,255,255,0.08),0_10px_24px_-10px_rgba(0,0,0,0.52)]',
        destructive:
          'text-white bg-gradient-to-b from-[#A05130]/92 to-[#7A3B20]/96 border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_8px_20px_-8px_rgba(122,59,32,0.45)]',
        ghost: 'bg-transparent text-inherit hover:bg-white/10',
      },
      size: {
        default: 'h-10 px-5 rounded-xl text-sm',
        sm: 'h-8 text-xs gap-1.5 px-3.5 rounded-lg',
        lg: 'h-11 sm:h-12 rounded-xl px-5 sm:px-6 text-xs sm:text-sm',
        xl: 'h-12 rounded-2xl px-7 text-sm',
        xxl: 'h-14 rounded-2xl px-9 text-base',
        icon: 'size-9 rounded-full',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

/**
 * Pure GPU-composited Liquid Glass button (no heavy SVG feTurbulence filter)
 * so scrolling and lower-FPS mobile devices remain silky smooth while keeping
 * high-contrast legible button labels.
 */
function LiquidButton({
  className,
  variant,
  size,
  asChild = false,
  children,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof liquidbuttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : 'button';

  return (
    <Comp
      data-slot="liquid-button"
      className={cn(
        'overflow-hidden',
        liquidbuttonVariants({ variant, size, className })
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1.5 top-[1px] h-[44%] rounded-t-[inherit] rounded-b-full bg-gradient-to-b from-white/30 via-white/8 to-transparent"
      />
      <span className="relative z-10 inline-flex items-center gap-2">
        {children}
      </span>
    </Comp>
  );
}

type ColorVariant = 'default' | 'primary' | 'success' | 'error' | 'gold' | 'bronze';

interface MetalButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ColorVariant;
}

const colorVariants: Record<
  ColorVariant,
  { outer: string; inner: string; button: string; textColor: string }
> = {
  default: {
    outer: 'bg-gradient-to-b from-[#23211E] to-[#A0A0A0]',
    inner: 'bg-gradient-to-b from-[#FAFAFA] via-[#3E3E3E] to-[#E5E5E5]',
    button: 'bg-gradient-to-b from-[#B9B9B9] to-[#969696]',
    textColor: 'text-white',
  },
  primary: {
    outer: 'bg-gradient-to-b from-[#173322] to-[#7FB692]',
    inner: 'bg-gradient-to-b from-[#DCEBDF] via-[#1C3C28] to-[#C8DACB]',
    button: 'bg-gradient-to-b from-[#346E49] to-[#254D34]',
    textColor: 'text-white',
  },
  success: {
    outer: 'bg-gradient-to-b from-[#005A43] to-[#7CCB9B]',
    inner: 'bg-gradient-to-b from-[#E5F8F0] via-[#00352F] to-[#D1F0E6]',
    button: 'bg-gradient-to-b from-[#9ADBC8] to-[#3E8F7C]',
    textColor: 'text-[#0B2A23]',
  },
  error: {
    outer: 'bg-gradient-to-b from-[#5A0000] to-[#FFAEB0]',
    inner: 'bg-gradient-to-b from-[#FFDEDE] via-[#680002] to-[#FFE9E9]',
    button: 'bg-gradient-to-b from-[#F08D8F] to-[#A45253]',
    textColor: 'text-[#FFF7F0]',
  },
  gold: {
    outer: 'bg-gradient-to-b from-[#917100] to-[#EAD98F]',
    inner: 'bg-gradient-to-b from-[#FFFDDD] via-[#856807] to-[#FFF1B3]',
    button: 'bg-gradient-to-b from-[#FFEBA1] to-[#9B873F]',
    textColor: 'text-[#3A2D03]',
  },
  bronze: {
    outer: 'bg-gradient-to-b from-[#864813] to-[#E9B486]',
    inner: 'bg-gradient-to-b from-[#EDC5A1] via-[#5F2D01] to-[#FFDEC1]',
    button: 'bg-gradient-to-b from-[#FFE3C9] to-[#A36F3D]',
    textColor: 'text-[#3B1D05]',
  },
};

const MetalButton = React.forwardRef<HTMLButtonElement, MetalButtonProps>(
  ({ children, className, variant = 'default', ...props }, ref) => {
    const colors = colorVariants[variant];
    return (
      <div
        className={cn(
          'relative inline-flex rounded-xl p-[1.5px] shadow-[0_4px_12px_-4px_rgba(0,0,0,0.22)] transition-transform duration-150 active:translate-y-[1px] active:scale-[0.985]',
          colors.outer
        )}
      >
        <div className={cn('relative rounded-[10px] p-[1px]', colors.inner)}>
          <button
            ref={ref}
            className={cn(
              'relative z-10 inline-flex h-10 cursor-pointer items-center justify-center overflow-hidden rounded-[9px] px-5 text-sm font-semibold outline-none transition-[filter] duration-150 hover:brightness-105 focus-visible:ring-2 focus-visible:ring-[#254D34]',
              colors.button,
              colors.textColor,
              className
            )}
            {...props}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-1 top-[1px] h-[42%] rounded-t-[inherit] bg-gradient-to-b from-white/28 to-transparent"
            />
            <span className="relative z-10 inline-flex items-center gap-2">
              {children}
            </span>
          </button>
        </div>
      </div>
    );
  }
);
MetalButton.displayName = 'MetalButton';

export { Button, buttonVariants, liquidbuttonVariants, LiquidButton, MetalButton };
