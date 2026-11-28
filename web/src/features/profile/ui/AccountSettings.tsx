import { Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GoogleSignInButton } from '@/features/auth';
import { readApiError } from '@/shared/api/error-reader';
import { getRuntimeConfig } from '@/shared/environment/runtime-config';
import { getAccessToken, getCachedUser, type AuthUser } from '@/shared/session';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
} from '@/shared/ui';
import { createAccountDeletionChallenge, deleteAccount } from '../api/profile-api';

interface AccountSettingsProps {
  user: AuthUser;
  onDeleted: () => void;
}

export function AccountSettings({ user, onDeleted }: AccountSettingsProps) {
  const [open, setOpen] = useState(false);
  const [nonce, setNonce] = useState<string | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const challengeRequest = useRef<AbortController | null>(null);
  const deletionPending = useRef(false);

  useEffect(() => () => challengeRequest.current?.abort(), []);

  async function requestChallenge() {
    challengeRequest.current?.abort();
    const controller = new AbortController();
    challengeRequest.current = controller;
    setNonce(null);
    setIdToken(null);
    setError(null);
    setLoadingChallenge(true);

    try {
      const nextNonce = await createAccountDeletionChallenge(controller.signal);
      if (!controller.signal.aborted) {
        setNonce(nextNonce);
      }
    } catch (cause: unknown) {
      if (!controller.signal.aborted && readApiError(cause).status !== 401) {
        setError('Não foi possível iniciar a confirmação com o Google.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoadingChallenge(false);
      }
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    if (deletionPending.current) return;
    setOpen(nextOpen);
    if (nextOpen) {
      void requestChallenge();
      return;
    }
    challengeRequest.current?.abort();
    setNonce(null);
    setIdToken(null);
    setError(null);
    setLoadingChallenge(false);
  }

  async function confirmDeletion() {
    if (!idToken || deletionPending.current) return;
    const accessToken = getAccessToken();
    deletionPending.current = true;
    setIsDeleting(true);
    setError(null);

    try {
      await deleteAccount(idToken);
      if (accessToken === getAccessToken() || getCachedUser()?.id === user.id) {
        onDeleted();
      }
    } catch (cause: unknown) {
      const { status, code } = readApiError(cause);
      setIdToken(null);
      setNonce(null);
      if (status === 403 && code === 'GOOGLE_ACCOUNT_MISMATCH') {
        setError('Use a mesma conta Google com que você entrou no Poente.');
      } else if (status === 400 && code === 'ACCOUNT_DELETION_REAUTH_REQUIRED') {
        setError('A confirmação com o Google é inválida ou expirou. Tente novamente.');
      } else if (status !== 401) {
        setError('Não foi possível concluir a exclusão. Tente novamente.');
      }
    } finally {
      deletionPending.current = false;
      setIsDeleting(false);
    }
  }

  return (
    <Card id="account" className="scroll-mt-20">
      <CardHeader>
        <CardTitle as="h2" className="font-display text-lg font-semibold">
          Conta
        </CardTitle>
        <CardDescription>Exclua sua conta e os dados associados a ela.</CardDescription>
      </CardHeader>
      <CardContent>
        <ConfirmDialog
          open={open}
          onOpenChange={handleOpenChange}
          trigger={
            <Button variant="danger" leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}>
              Excluir conta
            </Button>
          }
          title="Excluir conta"
          description="Sua conta no Poente, seu perfil, suas viagens e suas atividades serão apagados. Essa ação é permanente."
          confirmLabel="Excluir conta definitivamente"
          confirmDisabled={!idToken}
          isConfirming={isDeleting}
          onConfirm={() => void confirmDeletion()}
        >
          <div className="mt-4 space-y-3">
            <p className="text-sm text-text-secondary">
              Confirme com a mesma conta Google.
              <strong className="block break-words text-text-primary">{user.email}</strong>
            </p>
            {loadingChallenge ? (
              <p role="status" className="text-sm text-text-secondary">
                Preparando a confirmação com o Google…
              </p>
            ) : null}
            {error ? (
              <div className="space-y-2">
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
                <Button variant="secondary" size="sm" onClick={() => void requestChallenge()}>
                  Tentar novamente
                </Button>
              </div>
            ) : null}
            {nonce && !idToken ? (
              <GoogleSignInButton
                clientId={getRuntimeConfig().googleClientId}
                nonce={nonce}
                onCredential={setIdToken}
              />
            ) : null}
            {idToken && !isDeleting ? (
              <p role="status" className="text-sm text-text-secondary">
                Agora confirme a exclusão definitiva.
              </p>
            ) : null}
          </div>
        </ConfirmDialog>
      </CardContent>
    </Card>
  );
}
