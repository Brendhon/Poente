import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardFooter, CardHeader, Skeleton } from '@/shared/ui';

const SKELETON_ITEMS = [0, 1, 2, 3, 4, 5] as const;

export function TripListSkeleton() {
  const { t } = useTranslation('trips');
  return (
    <div
      role="status"
      aria-label={t('trip.loading')}
      className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
    >
      {SKELETON_ITEMS.map((item) => (
        <Card key={item} className="flex h-56 flex-col">
          <CardHeader className="gap-3">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-6 w-3/4" />
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-3 pt-3">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-4 w-full" />
            <div className="mt-auto flex gap-1.5">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
          </CardContent>
          <CardFooter className="justify-between">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-4" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
