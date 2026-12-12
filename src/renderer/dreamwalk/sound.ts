import { trainRoom } from './rooms'

// A continuous score with a different room tone, tuning and footfall in each place.
export function createSound(initialDay: number) {
    const context = new AudioContext()
    const master = context.createGain()
    master.gain.value = 0
    master.connect(context.destination)
    const echo = context.createDelay()
    echo.delayTime.value = 0.47
    const feedback = context.createGain()
    feedback.gain.value = 0.27
    echo.connect(feedback).connect(echo)
    const space = context.createStereoPanner()
    const drift = context.createOscillator()
    drift.frequency.value = 0.073
    const width = context.createGain()
    width.gain.value = 0.73
    drift.connect(width).connect(space.pan)
    drift.start()
    feedback.connect(space).connect(master)
    const length = context.sampleRate * 6
    const surf = context.createBuffer(1, length, context.sampleRate)
    const samples = surf.getChannelData(0)
    for (let i = 0; i < length; i++)
        samples[i] = (Math.random() - 0.5) * (0.24 + 0.11 * Math.sin((2 * Math.PI * i) / length))
    const waves = context.createBufferSource()
    waves.buffer = surf
    waves.loop = true
    const filter = context.createBiquadFilter()
    filter.frequency.value = 450
    waves.connect(filter).connect(master)
    waves.start()

    // The wheels and projector share a loop of paired impacts. Sliding
    // its speed and gain leaves the sustained sounds alone as rooms change.
    const pulseLength = Math.round(context.sampleRate * 0.715)
    const rhythm = context.createBuffer(1, pulseLength, context.sampleRate)
    const strikes = rhythm.getChannelData(0)
    for (let i = 0; i < pulseLength; i++) {
        const t = i / context.sampleRate
        const beat = (at: number) => (at < 0 ? 0 : Math.min(1, at * 530) * Math.exp(-at * 39))
        strikes[i] = (beat(t) + 0.69 * beat(t - 0.14)) * (samples[i] + 0.09 * Math.sin(t * 713))
    }
    const motor = context.createBufferSource()
    motor.buffer = rhythm
    motor.loop = true
    const level = context.createGain()
    level.gain.value = 0
    const rail = context.createBiquadFilter()
    rail.frequency.value = 1509
    motor.connect(rail).connect(level).connect(master)
    motor.start()

    // The same two low oscillators wander between rooms, so going through a
    // threshold never cuts an existing note off or starts a new audio graph.
    const drone = context.createGain()
    drone.gain.value = 0.018
    drone.connect(master)
    const voices = [1, 1.008].map((ratio) => {
        const voice = context.createOscillator()
        voice.type = 'sine'
        voice.frequency.value = 55 * ratio
        voice.connect(drone)
        voice.start()
        return voice
    })
    const ambience = [
        [316, 55, 1.008, 0.017],
        [1042, 74, 1.508, 0.018],
        [272, 48, 1.491, 0.024],
        [660, 65.41, 2.018, 0.019],
        [1782, 46.25, 1.053, 0.023],
        [403, 58.27, 1.49, 0.021],
        [510, 55, 2.001, 0.016],
        [371, 49, 1.502, 0.022]
    ]
    function retune(place: number, glide: number) {
        const [cut, hz, interval, gain] = ambience[place]
        const now = context.currentTime
        level.gain.setTargetAtTime(place === trainRoom ? 0.48 : place === 5 ? 0.095 : 0, now, glide)
        motor.playbackRate.setTargetAtTime(place === 5 ? 5.72 : 1, now, glide)
        filter.frequency.setTargetAtTime(cut, now, glide)
        voices[0].frequency.setTargetAtTime(hz, now, glide)
        voices[1].frequency.setTargetAtTime(hz * interval, now, glide)
        drone.gain.setTargetAtTime(gain, now, glide)
    }
    retune(initialDay, 0.01)
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
    const roots = [0, -5, -3, -8, -7, -3, -5, -2]
    const phrases = [
        [0, 1, 3, 2, 0, 4, 1, 2],
        [2, 1, 2, 0, 2, 1, 3, 2],
        [0, 3, 1, 4, 1, 2, 0, 3],
        [3, 2, 1, 0, 1, 2, 1, 0],
        [0, 0, 4, 0, 2, 0, 4, 0],
        [4, 2, 3, 0, 3, 1, 4, 2],
        [1, 0, 3, 1, 4, 2, 0, 1],
        [4, 3, 1, 0, 3, 1, 2, 0]
    ]
    let day = initialDay
    function bell(degree: number, at: number, volume: number, decay: number) {
        const note = context.createOscillator()
        const dissonant = (day === 1 || day === 4) && degree % 3 === 1
        note.frequency.value = 220 * 2 ** ((scale[degree] + roots[day] - Number(dissonant)) / 12)
        if (day === 1 || day === 5) note.type = 'triangle'
        const envelope = context.createGain()
        envelope.gain.setValueAtTime(0, at)
        envelope.gain.linearRampToValueAtTime(volume, at + Math.min(0.64, decay * 0.045))
        envelope.gain.exponentialRampToValueAtTime(0.0001, at + decay)
        note.connect(envelope)
        envelope.connect(master)
        envelope.connect(echo)
        note.start(at)
        note.stop(at + decay)
    }
    function noise(hz: number, volume: number, duration: number, delay = 0) {
        const source = context.createBufferSource()
        source.buffer = surf
        const low = context.createBiquadFilter()
        low.frequency.value = hz
        const gain = context.createGain()
        const start = context.currentTime + delay
        gain.gain.setValueAtTime(0, start)
        gain.gain.linearRampToValueAtTime(volume, start + 0.006)
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
        source.connect(low).connect(gain).connect(master)
        source.start(start, Math.random() * 5, duration + 0.017)
    }
    function paper() {
        noise(3810, 0.25, 0.104)
        noise(2206, 0.16, 0.21, 0.056)
    }
    let next = 0
    let measure = 0
    let timer: number | undefined
    // Keep the score on the audio clock. A pause menu, reduced motion
    // or a long read can leave the scene without animation frames.
    function schedule() {
        window.clearTimeout(timer)
        if (context.state !== 'running') return
        const now = context.currentTime
        if (next <= now + 0.35) {
            const at = Math.max(next, now)
            const root = phrases[day][measure++ % 8]
            bell(root, at, 0.072, 8)
            bell(root + 2, at + 0.64, 0.051, 6)
            bell(root + 4, at + 1.54, 0.033, 4)
            next = at + 5.72
        }
        timer = window.setTimeout(schedule, (next - now - 0.25) * 1000)
    }
    context.onstatechange = schedule
    return {
        async enable() {
            await context.resume()
            master.gain.setTargetAtTime(0.52, context.currentTime, 0.18)
            schedule()
        },
        paper,
        remember(seed: number) {
            const now = context.currentTime
            if (day === 0 || day === 3 || day === 6 || day === trainRoom) paper()
            if (day === 1) {
                noise(849, 0.78, 0.132)
                bell(6, now + 0.04, 0.047, 0.14)
                bell(7, now + 0.051, 0.036, 0.14)
            }
            if (day === 4) noise(5815, 0.42, 0.44)
            const high = day === 2 || day === 3
            bell(3 + (seed % 3), now, 0.071, high ? 3.6 : 1.6)
            bell(6 + (seed % 4), now + 0.17, 0.054, high ? 4.3 : 2.6)
        },
        travel(place: number) {
            day = place
            retune(place, 0.48)
            bell(5, context.currentTime + 0.02, 0.062, 3)
        },
        step() {
            const cutoff = [525, 1210, 880, 2097, 350, 432, 982, 613][day]
            const duration = [0.142, 0.118, 0.29, 0.141, 0.192, 0.104, 0.132, 0.182][day]
            noise(cutoff, day === 2 ? 0.5 : 0.42, duration)
        },
        pause(paused: boolean) {
            if (paused) void context.suspend()
            else void context.resume()
        },
        dispose() {
            context.onstatechange = null
            window.clearTimeout(timer)
            void context.close()
        }
    }
}
