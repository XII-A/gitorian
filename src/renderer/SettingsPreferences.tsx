import { useMemo } from 'react'
import type { State } from '../shared/model'
import { Combobox } from './components/arc/combobox/combobox'
import { NumberField } from './components/arc/number-field/number-field'
import { Select } from './components/arc/select/select'
import { Switch } from './components/arc/switch/switch'
import { timezoneOptions } from './settings-model'
import { CalendarDays, RefreshCw } from 'lucide-react'

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const startOptions = weekdays.map((label, index) => ({ value: String(index), label }))
type Preferences = Pick<State['settings'], 'timezone' | 'weekStart' | 'refreshMinutes'>

export function SettingsPreferences({
    settings,
    savedTimezone,
    lastInterval,
    change
}: {
    settings: Preferences
    savedTimezone: string
    lastInterval: number
    change: (patch: Partial<Preferences>) => void
}) {
    const zones = useMemo(() => timezoneOptions(savedTimezone), [savedTimezone])
    const enabled = settings.refreshMinutes > 0
    return (
        <>
            <header className="settings-heading">
                <h3>Preferences</h3>
            </header>
            <section className="settings-preference-group" aria-labelledby="settings-calendar">
                <h4 id="settings-calendar">
                    <CalendarDays size={16} aria-hidden="true" />
                    Calendar
                </h4>
                <div className="settings-group">
                    <div className="settings-pair">
                        <Combobox
                            id="journal-timezone"
                            label="Timezone"
                            options={zones}
                            value={settings.timezone}
                            aria-invalid={!settings.timezone}
                            onValueChange={(timezone) => change({ timezone })}
                            placeholder="Search timezones"
                        />
                    </div>
                    <div className="settings-pair">
                        <Select
                            label="Week starts"
                            dir={document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr'}
                            value={String(settings.weekStart)}
                            options={startOptions}
                            onValueChange={(value) => change({ weekStart: Number(value) })}
                        />
                    </div>
                </div>
            </section>
            <section className="settings-preference-group" aria-labelledby="settings-activity">
                <h4 id="settings-activity">
                    <RefreshCw size={16} aria-hidden="true" />
                    Activity
                </h4>
                <div className="settings-group">
                    <div className="settings-switch-row">
                        <div className="settings-copy">
                            <label id="background-refresh-label" htmlFor="background-refresh">
                                Background refresh
                            </label>
                            <p id="background-refresh-hint">
                                {enabled
                                    ? 'Check for new activity while Gitorian is open.'
                                    : 'Refresh manually from the weekly overview.'}
                            </p>
                        </div>
                        <Switch
                            id="background-refresh"
                            aria-labelledby="background-refresh-label"
                            aria-describedby="background-refresh-hint"
                            checked={enabled}
                            onCheckedChange={(checked) => change({ refreshMinutes: checked ? lastInterval : 0 })}
                        />
                    </div>
                    <div className="settings-pair settings-interval">
                        <NumberField
                            label="Refresh interval"
                            min={1}
                            max={1440}
                            value={enabled ? settings.refreshMinutes : lastInterval}
                            disabled={!enabled}
                            onValueChange={(refreshMinutes) => change({ refreshMinutes })}
                            suffix={(minutes) => (minutes === 1 ? ' minute' : ' minutes')}
                        />
                    </div>
                </div>
            </section>
        </>
    )
}
