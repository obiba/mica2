import type { AxiosResponse } from 'axios';
import { defineStore } from 'pinia';
import { api } from 'src/boot/api';
import type { SessionDto } from 'src/models/Mica';

export const useAuthStore = defineStore('auth', () => {
  const sid = ref('');
  const version = ref('');
  const session = ref<SessionDto | null>(null);
  const reAuthRequired = ref(false);

  const isAdministrator = computed(() => session.value?.roles.includes('mica-administrator'));

  /** the roles with rights on all the documents */
  const GLOBAL_ROLES = ['mica-administrator', 'mica-reviewer', 'mica-editor'];
  const hasGlobalRole = computed(() => (session.value?.roles ?? []).some((role) => GLOBAL_ROLES.includes(role)));
  /** import studies from a remote Mica (same as the server's @RequiresAnyRole) */
  const canImportStudies = hasGlobalRole;
  /**
   * add and remove the members of a study or network: persons are shared, a user with document permissions only
   * may not change them (external editors do it in the PI Form app)
   */
  const canEditMembers = hasGlobalRole;
  /**
   * index datasets again (their "requires indexing" flag): the server asks for the publish permission on all
   * the datasets, a reviewer of some datasets only is refused
   */
  const canIndexDatasets = computed(() =>
    (session.value?.roles ?? []).some((role) => ['mica-administrator', 'mica-reviewer'].includes(role)),
  );

  const isAuthenticated = computed(() => {
    return session.value !== null;
  });

  function reset() {
    sid.value = '';
    version.value = '';
    session.value = null;
  }

  async function signin(username: string, password: string, authMethod: string, token: string) {
    const params = new URLSearchParams();
    params.append('username', username);
    params.append('password', password);
    sid.value = '';
    version.value = '';
    const headers = {};
    if (authMethod && token) {
      //headers[authMethod] = token;
    }
    return api.post('/auth/sessions', params, { headers }).then((response: AxiosResponse) => {
      if (response.status === 201) {
        const sessionUrl = response.headers['location'];
        sid.value = sessionUrl.split('/').pop();
        version.value = response.headers['x-mica-version'];
      }
      return response;
    });
  }

  async function signout() {
    return api.delete('/auth/session/_current').then((response) => {
      reset();
      return response;
    });
  }

  async function userProfile() {
    return api.get('/auth/session/_current').then((response) => {
      if (response.status === 200) {
        version.value = response.headers['x-mica-version'];
        session.value = response.data;
      }
      return response;
    });
  }

  return {
    sid,
    version,
    session,
    isAuthenticated,
    isAdministrator,
    canImportStudies,
    canEditMembers,
    canIndexDatasets,
    reAuthRequired,
    signin,
    signout,
    userProfile,
    reset,
  };
});
