import { ChevronDown, GitBranch } from 'lucide-react'
import type { Activity } from '../shared/model'
import { activityBranches } from './activity-details'
import { Badge } from './components/arc/badge/badge'
import { Popover, PopoverContent, PopoverTrigger } from './components/arc/popover/popover'
import { ScrollArea } from './components/arc/scroll-area/scroll-area'

export function ActivityBranches({ activity, activities }: { activity: Activity; activities: Activity[] }) {
    const { primary, remaining, label } = activityBranches(activity, activities)
    const suffixStart = primary ? Math.max(primary.lastIndexOf('/'), primary.lastIndexOf('-')) + 1 : 0
    return (
        <div className="hub-detail-branches">
            <dt>
                <GitBranch size={16} strokeWidth={1.5} aria-hidden="true" />
                {label}
            </dt>
            <dd>
                {primary ? (
                    <Popover>
                        <PopoverTrigger
                            className="hub-detail-branch-trigger"
                            aria-label={`${primary}, ${remaining.length ? `show all ${remaining.length + 1} branches` : 'show full branch name'}`}
                        >
                            <code className="hub-detail-primary-branch" dir="ltr">
                                {suffixStart > 0 && <span>{primary.slice(0, suffixStart)}</span>}
                                <span>{primary.slice(suffixStart)}</span>
                            </code>
                            {remaining.length > 0 && (
                                <Badge className="hub-detail-branch-count" size="sm" animateChanges={false}>
                                    <span dir="ltr">+{remaining.length}</span>
                                </Badge>
                            )}
                            <ChevronDown size={14} aria-hidden="true" />
                        </PopoverTrigger>
                        <PopoverContent
                            className="hub-detail-branch-popover"
                            aria-label={remaining.length ? 'Branches' : 'Branch'}
                        >
                            <ScrollArea
                                label="Branch names"
                                fade={8}
                                viewportClassName="hub-detail-branch-viewport"
                                maxHeight="min(280px, calc(var(--radix-popover-content-available-height) - 2px))"
                            >
                                <div className="hub-detail-branch-body">
                                    <h3>{remaining.length ? 'Branches' : 'Branch'}</h3>
                                    <ul className="hub-detail-branch-list">
                                        {[primary, ...remaining].map((branch) => (
                                            <li key={branch}>
                                                <code>
                                                    <bdi dir="ltr">{branch}</bdi>
                                                </code>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </ScrollArea>
                        </PopoverContent>
                    </Popover>
                ) : (
                    'No branch recorded'
                )}
            </dd>
        </div>
    )
}
