import { CompassIcon } from "lucide-react"
import { Link } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { Button } from "@/components/ui/button"

export function NotFoundPage() {
  return (
    <div className="py-10">
      <EmptyState
        icon={CompassIcon}
        title="Page not found"
        description="This route does not exist. The dashboard is the safest place to start."
        action={
          <Button asChild size="sm">
            <Link to="/">Go to dashboard</Link>
          </Button>
        }
      />
    </div>
  )
}
