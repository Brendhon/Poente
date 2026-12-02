import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getUserProfile,
  updateUserProfile,
  type UpdateUserProfilePayload,
} from '../api/profile-api';
import { savedTravelerKeys } from './useSavedTravelers';
import { profileKeys } from './profile-query-keys';

export function useUserProfileQuery(enabled = true) {
  return useQuery({
    queryKey: profileKeys.detail(),
    queryFn: ({ signal }) => getUserProfile(signal),
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export function useUpdateUserProfileMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateUserProfilePayload) => updateUserProfile(payload),
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData(profileKeys.detail(), updatedProfile);
      void queryClient.invalidateQueries({ queryKey: savedTravelerKeys.all });
    },
  });
}
