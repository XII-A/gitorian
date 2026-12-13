import { motionTokens } from './components/arc/motion-tokens'

const { duration, ease, stagger } = motionTokens
const fade = [{ opacity: 0 }, { opacity: 1 }]
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function transitionSettingsPage(page: Element, forward: boolean) {
    const reduced = prefersReducedMotion()
    const direction = (forward ? 1 : -1) * (page.matches(':dir(rtl)') ? -1 : 1)
    const transition = page.animate(
        reduced
            ? fade
            : [
                  { opacity: 0, transform: `translateX(${direction * 12}px)` },
                  { opacity: 1, transform: 'translateX(0)' }
              ],
        {
            duration: (reduced ? duration.instant : duration.exit) * 1000,
            easing: `cubic-bezier(${ease.standard.join(',')})`
        }
    )
    return () => transition.cancel()
}

export function revealImport(element: Element, index = 0) {
    const reduced = prefersReducedMotion()
    element.animate(
        reduced
            ? fade
            : [
                  { opacity: 0, transform: 'translateY(4px)' },
                  { opacity: 1, transform: 'translateY(0)' }
              ],
        {
            duration: (reduced ? duration.instant : duration.exit) * 1000,
            delay: reduced ? 0 : Math.min(index, 2) * stagger.item * 1000,
            easing: `cubic-bezier(${ease.enter.join(',')})`,
            fill: 'backwards'
        }
    )
}

export function revealSkippedAction(button: HTMLButtonElement) {
    button.animate(fade, {
        duration: (prefersReducedMotion() ? duration.instant : duration.fast) * 1000,
        easing: `cubic-bezier(${ease.enter.join(',')})`
    })
}
