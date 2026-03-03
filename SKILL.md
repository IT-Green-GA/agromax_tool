---
name: agroconnect-frontend-design
description: Apply the AgroConnect frontend design system (React + TypeScript + Tailwind + shadcn/ui) to any project. Includes complete color palette, component patterns, responsive layout, animations, and architecture conventions.
license: MIT
compatibility: opencode
metadata:
  audience: developers
  workflow: frontend
---

## What I do

Apply the AgroConnect design system and frontend architecture to a new or existing project. This includes:

- Setting up the full tech stack (React + TypeScript + Vite + Tailwind + shadcn/ui)
- Configuring the design token system (CSS custom properties in HSL)
- Implementing component patterns (CVA variants, ForwardRef, compound components)
- Establishing responsive layout patterns (mobile-first, safe areas)
- Adding animation utilities (Framer Motion + CSS keyframes)
- Structuring the project folder hierarchy

## When to use me

Use this skill when:
- Starting a new frontend project that should follow AgroConnect's design conventions
- Migrating an existing project to match AgroConnect's visual identity
- You need a reference for how components, colors, or layouts are structured in AgroConnect
- Building a new page or feature that must be visually consistent with AgroConnect

---

## 1. Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | React + TypeScript | 18.3.x + 5.8.x |
| Build | Vite | 5.4.x |
| Styling | Tailwind CSS | 3.4.x |
| Components | shadcn/ui (Radix UI primitives) | Latest |
| Animations | Framer Motion | 12.x |
| Icons | Lucide React | 0.462.x |
| Forms | React Hook Form + Zod | 7.x + 3.x |
| Data fetching | TanStack React Query | 5.x |
| Routing | React Router DOM | 6.x |
| Carousels | Embla Carousel React | 8.x |
| Toasts | Sonner | 1.x |
| Class utils | clsx + tailwind-merge + CVA | Latest |

### Core dependencies to install

```bash
# Core
npm install react react-dom react-router-dom typescript

# Styling & UI
npm install tailwindcss postcss autoprefixer tailwindcss-animate
npm install class-variance-authority clsx tailwind-merge
npm install @radix-ui/react-slot

# Icons & Animations
npm install lucide-react framer-motion

# Forms & Validation
npm install react-hook-form @hookform/resolvers zod

# Data
npm install @tanstack/react-query

# Extras
npm install embla-carousel-react sonner date-fns
```

---

## 2. Design Tokens (CSS Custom Properties)

All colors use **HSL format without the `hsl()` wrapper** in the CSS variable, and are consumed as `hsl(var(--token))` in Tailwind.

### File: `src/index.css`

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    /* Brand palette */
    --brand-dark-green: 159 100% 26%;    /* #008258 */
    --brand-medium-green: 148 99% 33%;   /* #01a850 */
    --brand-light-green: 140 73% 50%;    /* #20cc5a */
    --brand-text-gray: 123 11% 40%;      /* #5b715c */
    --brand-light-beige: 45 27% 93%;     /* #f3f1ea */

    /* Semantic tokens */
    --background: 45 27% 93%;
    --foreground: 123 11% 40%;
    --card: 0 0% 100%;
    --card-foreground: 123 11% 40%;
    --popover: 0 0% 100%;
    --popover-foreground: 123 11% 40%;
    --primary: 159 100% 26%;
    --primary-foreground: 0 0% 100%;
    --secondary: 148 99% 33%;
    --secondary-foreground: 0 0% 100%;
    --muted: 45 27% 88%;
    --muted-foreground: 123 11% 45%;
    --accent: 140 73% 50%;
    --accent-foreground: 0 0% 100%;
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 210 40% 98%;
    --border: 123 11% 85%;
    --input: 123 11% 85%;
    --ring: 159 100% 26%;
    --radius: 1rem;

    /* Sidebar tokens */
    --sidebar-background: 45 27% 98%;
    --sidebar-foreground: 123 11% 40%;
    --sidebar-primary: 159 100% 26%;
    --sidebar-primary-foreground: 0 0% 100%;
    --sidebar-accent: 45 27% 92%;
    --sidebar-accent-foreground: 123 11% 40%;
    --sidebar-border: 123 11% 85%;
    --sidebar-ring: 140 73% 50%;
  }

  .dark {
    --background: 159 50% 10%;
    --foreground: 45 27% 93%;
    --card: 159 40% 14%;
    --card-foreground: 45 27% 93%;
    --popover: 159 40% 14%;
    --popover-foreground: 45 27% 93%;
    --primary: 140 73% 50%;
    --primary-foreground: 159 50% 10%;
    --secondary: 148 99% 33%;
    --secondary-foreground: 0 0% 100%;
    --muted: 159 30% 18%;
    --muted-foreground: 45 27% 70%;
    --accent: 140 73% 50%;
    --accent-foreground: 0 0% 100%;
    --destructive: 0 62.8% 30.6%;
    --destructive-foreground: 45 27% 93%;
    --border: 159 20% 22%;
    --input: 159 20% 22%;
    --ring: 140 73% 50%;
    --sidebar-background: 159 50% 10%;
    --sidebar-foreground: 45 27% 93%;
    --sidebar-primary: 140 73% 50%;
    --sidebar-primary-foreground: 159 50% 10%;
    --sidebar-accent: 159 35% 16%;
    --sidebar-accent-foreground: 45 27% 93%;
    --sidebar-border: 159 20% 22%;
    --sidebar-ring: 140 73% 50%;
  }

  * {
    @apply border-border;
  }
  html {
    scroll-behavior: smooth;
    -webkit-overflow-scrolling: touch;
  }
  body {
    @apply bg-background text-foreground;
    overflow-x: hidden;
  }
}
```

### Color usage guide

| Token | Light | Dark | Use for |
|-------|-------|------|---------|
| `primary` | Dark green | Light green | Main buttons, links, active states |
| `secondary` | Medium green | Medium green | Alternative actions |
| `accent` | Light green | Light green | Highlights, emphasis |
| `destructive` | Red | Red | Errors, delete actions |
| `muted` | Light gray | Dark gray | Disabled, secondary text |
| `background` | Light beige | Deep green | Page background |
| `foreground` | Text gray | Light beige | Main text |
| `card` | White | Dark gray | Card backgrounds |

---

## 3. Tailwind Configuration

### File: `tailwind.config.ts`

```typescript
import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        brand: {
          "dark-green": "hsl(var(--brand-dark-green))",
          "medium-green": "hsl(var(--brand-medium-green))",
          "light-green": "hsl(var(--brand-light-green))",
          "text-gray": "hsl(var(--brand-text-gray))",
          "light-beige": "hsl(var(--brand-light-beige))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
```

---

## 4. Utility Function

### File: `src/lib/utils.ts`

```typescript
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

Always use `cn()` to merge conditional Tailwind classes.

---

## 5. Component Patterns

### Pattern A: CVA Variants (for components with visual variants)

```tsx
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3",
        lg: "h-11 rounded-md px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
```

### Pattern B: Compound Components (for structural components)

```tsx
import * as React from "react";
import { cn } from "@/lib/utils";

const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("rounded-3xl border bg-card text-card-foreground shadow-sm", className)} {...props} />
  ),
);
Card.displayName = "Card";

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("flex flex-col space-y-1.5 p-6", className)} {...props} />
  ),
);
CardHeader.displayName = "CardHeader";

// CardTitle, CardDescription, CardContent, CardFooter follow same pattern...
```

### Pattern C: Form with React Hook Form + Zod

```tsx
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

const formSchema = z.object({
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "Mínimo 6 caracteres"),
});
type FormValues = z.infer<typeof formSchema>;

const MyForm = () => {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: "", password: "" },
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input type="email" placeholder="tu@email.com" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit">Enviar</Button>
      </form>
    </Form>
  );
};
```

---

## 6. Responsive Design

### Breakpoints (Tailwind defaults)

| Name | Min width | Usage |
|------|----------|-------|
| (none) | 0px | Mobile-first base |
| `sm:` | 640px | Large phones |
| `md:` | 768px | Tablets |
| `lg:` | 1024px | Desktop |
| `xl:` | 1280px | Wide desktop |
| `2xl:` | 1400px | Container max |

### Mobile detection hook

```tsx
const MOBILE_BREAKPOINT = 768;

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined);
  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const onChange = () => setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    mql.addEventListener("change", onChange);
    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return !!isMobile;
}
```

### Common responsive patterns

```tsx
// Responsive text
<h1 className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-bold">

// Responsive grid
<div className="grid gap-3 sm:gap-4 md:gap-6 md:grid-cols-2 lg:grid-cols-3">

// Responsive padding
<div className="p-2 sm:p-3 md:p-4 lg:p-6">

// Hide/show by breakpoint
<div className="hidden md:block">Desktop only</div>
<div className="block md:hidden">Mobile only</div>

// Responsive icon sizing
<BookOpen className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
```

### Mobile optimizations in CSS

```css
/* Touch-safe areas on mobile */
@media (max-width: 767px) {
  button, a, [role="button"] {
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
}

/* Safe-area padding for notched phones */
.pb-safe { padding-bottom: env(safe-area-inset-bottom, 0px); }
.pt-safe { padding-top: env(safe-area-inset-top, 0px); }

/* Hide scrollbar */
.scrollbar-hide::-webkit-scrollbar { display: none; }
.scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
```

---

## 7. Animations

### CSS animation utilities (defined in `index.css`)

```css
@keyframes fadeInUp {
  from { opacity: 0; transform: translateY(30px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes slideInLeft {
  from { opacity: 0; transform: translateX(-30px); }
  to { opacity: 1; transform: translateX(0); }
}
@keyframes slideInRight {
  from { opacity: 0; transform: translateX(30px); }
  to { opacity: 1; transform: translateX(0); }
}
@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.05); }
}

.animate-fade-in { animation: fadeIn 0.6s ease-out forwards; }
.animate-fade-in-up { animation: fadeInUp 0.6s ease-out forwards; }
.animate-slide-in-left { animation: slideInLeft 0.6s ease-out forwards; }
.animate-slide-in-right { animation: slideInRight 0.6s ease-out forwards; }
.animate-pulse-slow { animation: pulse 2s ease-in-out infinite; }
```

### Framer Motion patterns

```tsx
import { motion, useScroll, useTransform } from "framer-motion";

// Fade-in on mount
<motion.div
  initial={{ opacity: 0, y: 20 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ duration: 0.5 }}
>

// Spring interaction
<motion.button
  whileTap={{ scale: 0.95 }}
  whileHover={{ scale: 1.05 }}
  transition={{ type: "spring", stiffness: 260, damping: 20 }}
>

// Scroll-linked animation
const { scrollYProgress } = useScroll({ target: ref });
const opacity = useTransform(scrollYProgress, [0, 0.5], [0, 1]);
<motion.div style={{ opacity }}>
```

### Tailwind transition utilities

```tsx
// Standard transitions
className="transition-colors duration-200"
className="transition-transform duration-300"
className="transition-shadow duration-200"
className="transition-all duration-300"

// Hover effects on cards
className="hover:shadow-lg transition-shadow"
className="group-hover:scale-105 transition-transform duration-300"
```

---

## 8. Icon System (Lucide React)

```tsx
import { BookOpen, ChevronRight, CheckCircle, Menu, X, Sun, Moon } from "lucide-react";

// Standard sizes
<Icon className="h-4 w-4" />   // Small (in buttons, badges)
<Icon className="h-5 w-5" />   // Medium (in navigation)
<Icon className="h-6 w-6" />   // Large (section headers)
<Icon className="h-8 w-8" />   // Extra large (hero sections)

// With semantic color
<BookOpen className="h-5 w-5 text-primary" />
<CheckCircle className="h-4 w-4 text-green-500" />
<AlertCircle className="h-4 w-4 text-destructive" />
```

---

## 9. Project Structure

```
src/
├── components/
│   ├── ui/                    # shadcn/ui base components
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── dialog.tsx
│   │   ├── form.tsx
│   │   ├── input.tsx
│   │   ├── sidebar.tsx
│   │   └── ...
│   ├── auth/                  # Auth-related components
│   ├── layouts/               # Layout wrappers
│   ├── dashboard/             # Feature: dashboard
│   │   ├── DashboardLayout.tsx
│   │   ├── tabs/
│   │   └── ...
│   ├── course/                # Feature: courses
│   │   ├── management/
│   │   └── viewers/
│   └── [feature]/             # Other feature folders
├── pages/                     # Route page components
├── hooks/                     # Custom React hooks
│   ├── use-mobile.tsx
│   └── ...
├── contexts/                  # React contexts
├── lib/
│   └── utils.ts               # cn() and shared utilities
├── index.css                  # Design tokens + global styles
└── App.tsx                    # Root with router
```

### Naming conventions

- **Components**: PascalCase files (`CourseCard.tsx`, `DashboardLayout.tsx`)
- **Hooks**: camelCase with `use` prefix (`use-mobile.tsx`, `useAuth.ts`)
- **UI components**: lowercase (`button.tsx`, `card.tsx`) — shadcn/ui convention
- **Feature folders**: lowercase (`course/`, `dashboard/`, `auth/`)
- **Path alias**: `@/` maps to `src/`

---

## 10. Key Conventions

1. **All colors via CSS custom properties** — never hardcode hex/rgb in components
2. **`cn()` for all className merging** — enables override from parent
3. **ForwardRef on all UI components** — allows ref passing
4. **`asChild` prop via Radix Slot** — for polymorphic rendering
5. **Mobile-first responsive** — base styles for mobile, add with `sm:`, `md:`, `lg:`
6. **HSL color format** — all tokens stored as `H S% L%` (no `hsl()` wrapper)
7. **Dark mode via `.dark` class** — toggled on `<html>` element
8. **Spanish UI text** — all user-facing text in Spanish
9. **Semantic color tokens** — use `primary`, `secondary`, `accent`, `destructive`, not raw colors
10. **Cards with `rounded-3xl`** — generous border radius for friendly feel
