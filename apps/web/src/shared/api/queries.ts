import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import type { Bbox, CellFilters, ModerationResult } from '@svyaz-est/contracts';
import { gateway } from './gateway';
import { notify } from './notify';

export const queryKeys = {
  catalog: ['catalog'] as const,
  mapCells: (filtersKey: string, viewportKey: string) => ['map-cells', filtersKey, viewportKey] as const,
  cellSummary: (cellId: string | null, filtersKey: string, viewportKey: string) =>
    ['cell-summary', cellId, filtersKey, viewportKey] as const,
  myObservations: (role: string, storeVersion: number) => ['my-observations', role, storeVersion] as const,
  adminObservations: (storeVersion: number) => ['admin-observations', storeVersion] as const,
  moderationJournal: (storeVersion: number) => ['moderation-journal', storeVersion] as const,
};

export function useCatalog() {
  return useQuery({
    queryKey: queryKeys.catalog,
    queryFn: async () => gateway.getCatalog(),
    staleTime: Infinity,
  });
}

export function useMapCells(filters: CellFilters, filtersKey: string, viewport: Bbox | null, viewportKey: string) {
  return useQuery({
    queryKey: queryKeys.mapCells(filtersKey, viewportKey),
    queryFn: () => gateway.getMapCells(filters, viewport ?? undefined),
    enabled: viewportKey !== undefined,
    placeholderData: (previous) => previous,
  });
}

export function useCellSummary(
  cellId: string | null,
  filters: CellFilters,
  filtersKey: string,
  viewport: Bbox | null,
  viewportKey: string,
) {
  return useQuery({
    queryKey: queryKeys.cellSummary(cellId, filtersKey, viewportKey),
    queryFn: () => gateway.getCellSummary(cellId!, filters, viewport ?? undefined),
    enabled: cellId !== null,
  });
}

export function useMyObservations(role: string, storeVersion: number, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.myObservations(role, storeVersion),
    queryFn: () => gateway.getMyObservations(),
    enabled,
  });
}

export function useAdminObservations(enabled: boolean) {
  return useQuery({
    queryKey: ['admin-observations'],
    queryFn: () => gateway.getAdminObservations(),
    enabled,
  });
}

export function useModerationJournal(enabled: boolean) {
  return useQuery({
    queryKey: ['moderation-journal'],
    queryFn: () => gateway.getModerationJournal(),
    enabled,
  });
}

function useGatewayMutation<TData, TVars>(
  mutationFn: (vars: TVars) => Promise<TData>,
  onSuccess: (data: TData, vars: TVars, queryClient: QueryClient) => void,
  successMessage: string,
  errorTitle: string,
) {
  const queryClient = useQueryClient();
  return useMutation<TData, Error, TVars>({
    mutationFn,
    onSuccess: (data, vars) => {
      onSuccess(data, vars, queryClient);
      notify.success(successMessage);
    },
    onError: (error) => notify.error(errorTitle, error),
  });
}

export function useModerateObservation(reasonCode: string) {
  return useGatewayMutation<ModerationResult, { observationId: string; action: 'hide' | 'restore' }>(
    ({ observationId, action }) => gateway.moderateObservation(observationId, action, reasonCode),
    (_data, _vars, queryClient) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-observations'] });
      void queryClient.invalidateQueries({ queryKey: ['moderation-journal'] });
      void queryClient.invalidateQueries({ queryKey: ['map-cells'] });
    },
    'Решение применено — ячейки пересчитаны.',
    'Не удалось применить решение',
  );
}

export function useDeleteObservation() {
  return useGatewayMutation<void, string>(
    (observationId) => gateway.deleteObservation(observationId),
    (_data, _vars, queryClient) => {
      void queryClient.invalidateQueries({ queryKey: ['my-observations'] });
      void queryClient.invalidateQueries({ queryKey: ['map-cells'] });
    },
    'Запись удалена — агрегаты ячеек пересчитаны.',
    'Не удалось удалить запись',
  );
}

export function useDeleteAccount() {
  return useGatewayMutation<{ requestId: string; status: string }, void>(
    () => gateway.deleteAccount(),
    (_data, _vars, queryClient) => {
      void queryClient.invalidateQueries();
    },
    'Аккаунт удалён: записи исключены из активной выдачи, сессия завершена.',
    'Не удалось удалить аккаунт',
  );
}
