import { ArrowLeftIcon } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { Link, useParams, useSearch } from "@tanstack/react-router";
import { ROOT_ROUTES, ROUTE_IDS } from "@web/common/constants/routes";
import { ID_MAIN } from "@web/common/constants/web.constants";
import { formatLifeWeekRange } from "@web/views/Life/formatLifeWeekRange";
import { LifeWeekEvents } from "@web/views/Life/LifeWeekEvents";

export function LifeArchiveWeek() {
  const { dateString } = useParams({ from: ROUTE_IDS.LIFE_ARCHIVE_WEEK });
  const search = useSearch({ from: ROUTE_IDS.LIFE_ARCHIVE_WEEK });
  return (
    <main
      id={ID_MAIN}
      className="h-dvh overflow-y-auto bg-background text-text"
    >
      <div className="mx-auto max-w-2xl space-y-5 px-5 py-6 sm:px-8">
        <Link
          to={ROOT_ROUTES.LIFE}
          search={search}
          className="c-focus-ring inline-flex items-center gap-2 rounded-sm text-sm text-text-muted hover:text-text"
        >
          <ArrowLeftIcon aria-hidden="true" size={16} />
          Back to Life
        </Link>
        <header className="space-y-1 border-border border-b pb-4">
          <p className="text-sm text-text-muted">Archived week</p>
          <h1 className="font-semibold text-2xl">
            {formatLifeWeekRange(dateString)}
          </h1>
        </header>
        <LifeWeekEvents date={dateString} historical />
      </div>
    </main>
  );
}
