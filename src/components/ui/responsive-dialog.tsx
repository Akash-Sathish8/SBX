import * as React from 'react'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@/components/ui/drawer'
import { useIsMobile } from '@/lib/useIsMobile'
import { cn } from '@/lib/utils'

// Dialog on desktop, brand-skinned vaul bottom Drawer on phones (the shadcn
// responsive-dialog pattern). The API mirrors Dialog so conversions are
// mechanical: swap the imports, optionally add `drawerClassName` for
// phone-specific inner styling. Everything stays at the portal-standard z-50.
//
// Modal fit guide (see the mobile-port plan): dense flows (log-a-game picker,
// rate panel, edit profile, tip prompt) belong here; the map dialog does NOT
// (vaul's drag-to-dismiss fights map panning), and AuthModal keeps its own
// hand-rolled sheet.

const IsDrawerCtx = React.createContext(false)

function ResponsiveDialog({
  repositionInputs,
  ...props
}: React.ComponentProps<typeof Dialog> & {
  /** vaul-only: set false if the sheet jumps when the iOS keyboard opens */
  repositionInputs?: boolean
}) {
  const isMobile = useIsMobile()
  return (
    <IsDrawerCtx.Provider value={isMobile}>
      {isMobile ? (
        <Drawer repositionInputs={repositionInputs} {...props} />
      ) : (
        <Dialog {...props} />
      )}
    </IsDrawerCtx.Provider>
  )
}

function ResponsiveDialogContent({
  className,
  drawerClassName,
  children,
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof DialogContent> & {
  /** styles for the drawer's scrollable inner region (phones only) */
  drawerClassName?: string
}) {
  const isDrawer = React.useContext(IsDrawerCtx)
  if (!isDrawer) {
    return (
      <DialogContent className={className} showCloseButton={showCloseButton} {...props}>
        {children}
      </DialogContent>
    )
  }
  return (
    <DrawerContent
      // conflicting base classes in drawer.tsx are data-direction-scoped, so
      // these overrides must be too (tailwind-merge only dedupes within the
      // same variant prefix)
      className="border-ink bg-white data-[vaul-drawer-direction=bottom]:rounded-t-[18px] data-[vaul-drawer-direction=bottom]:border-t-[3px] data-[vaul-drawer-direction=bottom]:max-h-[92dvh]"
      {...props}
    >
      {/* The single scrollable child vaul watches: drag-to-dismiss only fires
          at scrollTop 0, so long lists scroll naturally inside the sheet. */}
      <div
        className={cn(
          'overflow-y-auto overscroll-contain px-5 pt-3 pb-[max(20px,env(safe-area-inset-bottom))]',
          drawerClassName,
        )}
      >
        {children}
      </div>
    </DrawerContent>
  )
}

function ResponsiveDialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogTitle>) {
  const isDrawer = React.useContext(IsDrawerCtx)
  const Comp = isDrawer ? DrawerTitle : DialogTitle
  return <Comp className={className} {...props} />
}

function ResponsiveDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogDescription>) {
  const isDrawer = React.useContext(IsDrawerCtx)
  const Comp = isDrawer ? DrawerDescription : DialogDescription
  return <Comp className={className} {...props} />
}

function ResponsiveDialogClose({
  ...props
}: React.ComponentProps<typeof DialogClose>) {
  const isDrawer = React.useContext(IsDrawerCtx)
  const Comp = isDrawer ? DrawerClose : DialogClose
  return <Comp {...props} />
}

export {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogTitle,
  ResponsiveDialogDescription,
  ResponsiveDialogClose,
}
