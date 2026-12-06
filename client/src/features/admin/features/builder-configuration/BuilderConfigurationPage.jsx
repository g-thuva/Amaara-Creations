import { useBuilderConfiguration } from "@/features/admin/features/builder-configuration/useBuilderConfiguration.js";
import { BuilderPricingEditor } from "@/features/admin/features/builder-configuration/BuilderPricingEditor.jsx";
import { BuilderOptionsEditor } from "@/features/admin/features/builder-configuration/BuilderOptionsEditor.jsx";
import { BuilderVersionSummary } from "@/features/admin/features/builder-configuration/BuilderVersionSummary.jsx";
import { ErrorState, Skeleton } from '@/features/admin/shared/components/AdminUi.jsx';
import { ConfirmAction } from '@/features/admin/shared/components/ConfirmAction.jsx';
export default function BuilderConfigurationPage() {
  const config = useBuilderConfiguration();
  const { draft, data, error, notice, pending, test, save, publish } = config;
  if (data && !draft)
    return (
      <div className="admin-page admin-builder-editor">
        <h1>Custom builder</h1>
        <p>Create a draft to configure sticker sizes, options, and pricing.</p>
        {error && <p role="alert">{error}</p>}
        <button className="btn btn-primary" disabled={pending} onClick={config.createDraft}>
          {pending ? "Creating draft…" : "Create draft"}
        </button>
      </div>
    );
  if (!draft)
    return (
      <div className="admin-page admin-builder-editor">
        <h1>Custom builder</h1>
        {error ? <ErrorState message={error} retry={config.reload} /> : <Skeleton label="Loading configuration…" />}
      </div>
    );
  return (
    <div className="admin-page admin-builder-editor">
      <div className="page-header">
        <div className="header-content">
          <div>
            <h1>Custom builder configuration</h1>
            <p>
              Draft version {draft.versionNumber}; published version{" "}
              {data?.published?.versionNumber || "none"}.
            </p>
          </div>
          <div className="action-buttons">
            {config.dirty && <ConfirmAction onConfirm={config.discard} pending={pending} title="Discard draft changes" detail="Restore the last saved draft? Your unsaved changes will be lost."><button className="btn btn-outline-primary" disabled={pending}>Discard changes</button></ConfirmAction>}
            <button
              className="btn btn-outline-primary"
              disabled={pending}
              onClick={test}
            >
              Test quote
            </button>
            <button
              className="btn btn-primary"
              disabled={pending}
              onClick={save}
            >
              Save draft
            </button>
            <ConfirmAction onConfirm={publish} pending={pending} title="Publish builder configuration" detail="Publish the current builder configuration? Customer quotes will use the published version." destructive={false}><button
              className="btn btn-success"
              disabled={pending || config.dirty}
            >
              Publish
            </button></ConfirmAction>
          </div>
        </div>
      </div>
      {error && (
        <p className="out-of-stock-alert" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="badge-success" role="status">
          {notice}
        </p>
      )}
      <BuilderPricingEditor {...config} />
      <BuilderOptionsEditor {...config} />
      <BuilderVersionSummary data={data} />
    </div>
  );
}
