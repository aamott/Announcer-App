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
import { Link, Navigate, useParams } from 'react-router-dom';
import { Button, Spinner, StatusMessage } from '@announceit/ui';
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
  SetupSuccess,
  StaleTroubleshooting,
} from './WidgetSetupSections.js';

export function WidgetSetupPage() {
  const { widgetId = '' } = useParams();
  return <WidgetSetupBody key={widgetId} widgetId={widgetId} />;
}

function WidgetSetupBody({ widgetId }: { readonly widgetId: string }) {
  const { widget, loading, error, reload, refresh } = useWidget(widgetId);
  const [progress, setProgress] = useState(() => readGuidedSetupProgress(widgetId));
  const enteredUnverified = useRef<boolean | null>(null);

  const unverified = widget?.firstServedAt === null;
  const { lastCheckedAt, checkNow } = usePassiveEmbedVerification({
    active: Boolean(widget && unverified),
    onCheck: refresh,
  });

  if (widget && enteredUnverified.current === null) {
    enteredUnverified.current = widget.firstServedAt === null;
  }

  if (loading) {
    return (
      <SetupFocusShell widgetName="Widget setup" step={null}>
        <div className="flex min-h-64 items-center justify-center">
          <Spinner label="Loading widget setup" />
        </div>
      </SetupFocusShell>
    );
  }

  if (error) {
    return (
      <SetupFocusShell widgetName="Widget setup" step={null}>
        <div className="mt-8 flex flex-col items-start gap-3">
          <StatusMessage tone="error">{error}</StatusMessage>
          <Button variant="secondary" onClick={reload}>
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

  // A direct/deep link to setup for an already verified widget belongs on the
  // recurring management page. The success state below is only for a widget
  // that was unverified when this setup session began and verifies in place.
  if (enteredUnverified.current === false) {
    return <Navigate to={`/widgets/${widgetId}`} replace />;
  }

  const waitingSince = progress ? Date.parse(progress.startedAt) : null;
  const verification = deriveEmbedVerificationState({
    firstServedAt: widget.firstServedAt,
    waitingSince,
  });
  const platform = progress ? getSetupPlatform(progress.platformId) : null;
  let step: 1 | 2 | 3 = 1;
  if (verification.phase === 'verified' || verification.phase === 'stale') {
    step = 3;
  } else if (platform) {
    step = 2;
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

  if (widget.firstServedAt !== null) {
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
          Skip for now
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
