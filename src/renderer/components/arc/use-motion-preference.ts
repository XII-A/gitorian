import { useSyncExternalStore } from 'react'

// Motion 14 reads the preference at mount. Long-lived controls also need changes while open.
const reduced = typeof window === 'undefined' ? undefined : window.matchMedia('(prefers-reduced-motion: reduce)')

function subscribe(update: () => void) {
    reduced?.addEventListener('change', update)
    return () => reduced?.removeEventListener('change', update)
}

export function useMotionPreference() {
    return useSyncExternalStore(
        subscribe,
        () => reduced?.matches ?? false,
        () => false
    )
}
