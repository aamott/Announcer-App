/**
 * Guided widget setup focus mode (`/widgets/:id/setup`).
 *
 * This route intentionally bypasses AppShell: no sidebar or bottom navigation,
 * just a minimal exit/name/step bar. It owns widget loading, browser-local
 * platform resumption, passive verification polling, and the one-time success
 * transition. Verification phases themselves are derived exclusively through
 * `EmbedVerificationStatus`'s shared state machine.
 */
import { useRef, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { can } from '@announceit/permissions';
import { Button, Spinner, StatusMessage } from '@announceit/ui';
import { WidgetRoleProvider, useWidgetRole } from '../../auth/WidgetRoleContext.js';
import { invalidateWidgetRoles } from '../../auth/widgetMembershipApi.js';
import { useWidget } from '../../widgets/useWidgets.js';
import {
  deriveEmbedVerificationState,
  EmbedVerificationStatus,
} from '../../widgets/EmbedVerificationStatus.js';
import { getSetupPlatform, type SetupPlatformId } from '../../widgets/guidedSetupPlatforms.js';
import {
  readGuidedSetupProgress,
  selectGuidedSetupPlatform,
} from '../../widgets/guidedSetupProgress.js';
import { usePassiveEmbedVerification } from '../../widgets/usePassiveEmbedVerification.js';
import {
  DeveloperHandoff,
  LocalEmbedTestLink,
  PlatformInstallSteps,
  PlatformPicker,
  SetupFocusShell,
} from './WidgetSetupSections.js';
import { SetupSuccess, StaleTroubleshooting } from './WidgetSetupOutcomes.js';

export function WidgetSetupPage() {
  const { widgetId = '' } = useParams();
  return (
    <WidgetRoleProvider widgetId={widgetId}>
      <WidgetSetupBody key={widgetId} widgetId={widgetId} />
    </WidgetRoleProvider>
  );
}

function WidgetSetupBody({ widgetId }: { readonly widgetId: string }) {
  const { widget, loading, error, reload, refresh } = useWidget(widgetId);
  const roleState = useWidgetRole();
  const [searchParams] = useSearchParams();
  const [progress, setProgress] = useState(() => readGuidedSetupProgress(widgetId));
  const enteredUnverified = useRef<boolean | null>(null);

  // `?restart=1` (Settings → "Restart guided setup") reopens the install flow
  // for an already-verified widget instead of bouncing to the management page.
  const isRestart = searchParams.get('restart') === '1';
  const role = roleState?.status === 'ready' ? roleState.role : null;
  // Setup edits the embed config surface: owner/editor only, matching the
  // Settings Install section. Roles fail closed while unresolved.
  const canEditConfig = role !== null && can(role, 'widget.config.edit');

  const unverified = widget?.firstServedAt === null;
  const { lastCheckedAt, checkNow } = usePassiveEmbedVerification({
    active: Boolean(widget && unverified && canEditConfig),
    onCheck: refresh,
  });

  if (widget && enteredUnverified.current === null) {
    enteredUnverified.current = widget.firstServedAt === null;
  }

  if (loading || roleState?.status === 'loading') {
    return (
      <SetupFocusShell widgetName="Widget setup" step={null}>
        <div className="flex min-h-64 items-center justify-center">
          <Spinner label="Loading widget setup" />
        </div>
      </SetupFocusShell>
    );
  }

  // Widget-load and role-load failures share one error state; Try again
  // retries whichever source failed (role resolution re-fetches the shared
  // account map via invalidation).
  const roleError =
    roleState?.status === 'error'
      ? (roleState.error?.message ?? 'Could not verify your permissions for this widget.')
      : null;
  const loadError = error ?? roleError;
  if (loadError) {
    return (
      <SetupFocusShell widgetName={widget?.name ?? 'Widget setup'} step={null}>
        <div className="mt-8 flex flex-col items-start gap-3">
          <StatusMessage tone="error">{loadError}</StatusMessage>
          <Button
            variant="secondary"
            onClick={() => {
              if (error) reload();
              if (roleError) invalidateWidgetRoles();
            }}
          >
            Try again
          </Button>
        </div>
      </SetupFocusShell>
    );
  }

  if (!widget) {
    return (
      <SetupFocusShell widgetName="Widget setup" step={null}>
        <div className="mt-8">
          <StatusMessage tone="error">
            This widget does not exist, has been deleted, or you no longer have access to it.
          </StatusMessage>
        </div>
      </SetupFocusShell>
    );
  }

  // Guided setup is owner/editor territory (embed config). Collaborators who
  // cannot edit widget config land on the shared widget page instead — and
  // never start passive verification polling (gated above by canEditConfig).
  if (!canEditConfig) {
    return <Navigate to={`/widgets/${widgetId}`} replace />;
  }

  // A direct/deep link to setup for an already verified widget belongs on the
  // recurring management page — unless `?restart=1` deliberately reopens the
  // install flow. The success state below is only for a widget that was
  // unverified when this setup session began and verifies in place.
  if (enteredUnverified.current === false && !isRestart) {
    return <Navigate to={`/widgets/${widgetId}`} replace />;
  }

  const waitingSince = progress ? Date.parse(progress.startedAt) : null;
  const verification = deriveEmbedVerificationState({
    firstServedAt: widget.firstServedAt,
    waitingSince,
  });
  const platform = progress ? getSetupPlatform(progress.platformId) : null;
  // `null` hides the "Step n of 3" indicator — used when `?restart=1` reopens
  // the flow on an already-verified widget, where the step metaphor is moot.
  let step: 1 | 2 | 3 | null = null;
  if (unverified) {
    if (verification.phase === 'stale') step = 3;
    else step = platform ? 2 : 1;
  }

  function handlePlatformSelect(platformId: SetupPlatformId): void {
    const next = selectGuidedSetupPlatform(widgetId, platformId);
    setProgress(next);
    // The picker is intentionally tall on phones. After a choice, move the
    // customer directly to the tailored sequence rather than making them guess
    // that content appeared below the fold.
    window.setTimeout(() => {
      const target = document.getElementById('platform-steps-title');
      if (typeof target?.scrollIntoView === 'function') {
        target.scrollIntoView({ block: 'start' });
      }
    }, 0);
  }

  if (enteredUnverified.current && widget.firstServedAt !== null) {
    return (
      <SetupFocusShell widgetName={widget.name} step={3}>
        <SetupSuccess
          widgetId={widgetId}
          widgetName={widget.name}
          firstServedAt={widget.firstServedAt}
          widgetType={widget.type}
        />
      </SetupFocusShell>
    );
  }

  return (
    <SetupFocusShell widgetName={widget.name} step={step}>
      <div className="mb-4 flex justify-end">
        <Link
          to={`/widgets/${widgetId}`}
          className="
            rounded-control px-2 py-1 text-caption font-semibold text-muted transition-feedback
            hover:text-foreground
            focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
          "
        >
          {isRestart && !unverified ? 'Back to widget' : 'Skip for now'}
        </Link>
      </div>
      {platform && verification.phase === 'stale' ? (
        <>
          <EmbedVerificationStatus
            variant="setup"
            firstServedAt={widget.firstServedAt}
            waitingSince={waitingSince}
            lastCheckedAt={lastCheckedAt}
            onCheckNow={checkNow}
          />
          <div className="mt-4">
            <a
              href="#developer-handoff"
              className="text-caption font-semibold text-primary underline"
            >
              Email instructions to a developer
            </a>
          </div>
          <LocalEmbedTestLink widgetId={widgetId} />
          <StaleTroubleshooting platform={platform} widgetId={widgetId} />
          <DeveloperHandoff widgetId={widgetId} widgetName={widget.name} platform={platform} />
        </>
      ) : (
        <>
          <PlatformPicker selectedId={platform?.id ?? null} onSelect={handlePlatformSelect} />
          {platform ? (
            <>
              <DeveloperHandoff widgetId={widgetId} widgetName={widget.name} platform={platform} />
              <PlatformInstallSteps platform={platform} widgetId={widgetId} />
              <LocalEmbedTestLink widgetId={widgetId} />
              <div className="mt-10">
                <EmbedVerificationStatus
                  variant="setup"
                  firstServedAt={widget.firstServedAt}
                  waitingSince={waitingSince}
                  lastCheckedAt={lastCheckedAt}
                  onCheckNow={checkNow}
                />
              </div>
            </>
          ) : null}
        </>
      )}
    </SetupFocusShell>
  );
}
