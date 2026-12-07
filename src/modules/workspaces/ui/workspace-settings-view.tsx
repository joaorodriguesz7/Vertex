"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Check, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import type { WorkspaceDTO } from "@/modules/workspaces/domain/types";
import type { WorkspaceAiSettingsDTO } from "@/modules/intelligence/application/intelligence-service";
import { Button } from "@/design-system/primitives/button";
import { Input, Select, Textarea } from "@/design-system/primitives/input";
import { Dialog, DialogContent } from "@/design-system/primitives/dialog";
import { Badge, ErrorBanner } from "@/design-system/primitives/states";
import { ThemeToggle } from "@/design-system/patterns/theme-toggle";
import {
  QUALITY_PROFILES,
  readStoredQualityPreference,
  writeStoredQualityPreference,
} from "@/engines/spatial-3d/quality/profiles";
import type { QualityPreference } from "@/engines/spatial-3d/types";

interface WorkspaceSettingsViewProps {
  workspace: WorkspaceDTO;
  capabilities: {
    storageMode: "vercel-blob" | "local-dev" | "unavailable";
    aiConfigured: boolean;
  };
  initialAiSettings: WorkspaceAiSettingsDTO;
}

export function WorkspaceSettingsView({
  workspace,
  capabilities,
  initialAiSettings,
}: WorkspaceSettingsViewProps) {
  const router = useRouter();
  const [name, setName] = React.useState(workspace.name);
  const [description, setDescription] = React.useState(workspace.description ?? "");
  const [savedNotice, setSavedNotice] = React.useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [aiSettings, setAiSettings] = React.useState<WorkspaceAiSettingsDTO>(initialAiSettings);
  const [graphQualityVersion, setGraphQualityVersion] = React.useState(0);
  const graphQuality = React.useSyncExternalStore<QualityPreference>(
    React.useCallback(
      (onStoreChange) => {
        const handler = () => onStoreChange();
        window.addEventListener("storage", handler);
        return () => window.removeEventListener("storage", handler);
      },
      [],
    ),
    () => {
      void graphQualityVersion;
      return readStoredQualityPreference();
    },
    () => "auto",
  );

  const handleGraphQualityChange = (next: QualityPreference) => {
    writeStoredQualityPreference(next);
    setGraphQualityVersion((v) => v + 1);
  };

  const canEdit = workspace.role === "owner" || workspace.role === "editor";
  const canDelete = workspace.role === "owner";

  const updateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/workspaces/${workspace.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() ? description.trim() : null,
        }),
      });
      const json = (await res.json()) as { data?: WorkspaceDTO; error?: { message: string } };
      if (!res.ok) {
        throw new Error(json.error?.message ?? "Não foi possível salvar as alterações.");
      }
      return json.data;
    },
    onSuccess: () => {
      setSavedNotice(true);
      router.refresh();
      window.setTimeout(() => setSavedNotice(false), 3000);
    },
  });

  const aiSettingsMutation = useMutation({
    mutationFn: async (payload: { consentGranted: boolean; embeddingsEnabled: boolean }) => {
      const res = await fetch(`/api/workspaces/${workspace.id}/ai-settings`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        data?: WorkspaceAiSettingsDTO;
        error?: { message: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Falha ao atualizar privacidade de IA.");
      }
      return json.data;
    },
    onSuccess: (updated) => {
      setAiSettings(updated);
      router.refresh();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/workspaces/${workspace.id}`, { method: "DELETE" });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) {
        throw new Error(json.error?.message ?? "Não foi possível excluir o workspace.");
      }
    },
    onSuccess: () => {
      router.push("/workspaces");
      router.refresh();
    },
  });

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="space-y-1.5 border-b border-border-subtle pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-action">
          Preferências &amp; Privacidade
        </p>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-fg sm:text-[28px]">
          Configurações
        </h1>
        <p className="text-sm text-fg-secondary">
          Gerencie identidade, aparência, gráficos 3D, privacidade de IA e consumo do workspace.
        </p>
      </div>

      {/* Dados do workspace */}
      <section className="vertex-card space-y-4 rounded-[var(--radius-panel)] p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-fg">Dados do workspace</h2>
          <Badge>{workspace.role}</Badge>
        </div>

        {updateMutation.isError ? (
          <ErrorBanner title="Erro ao salvar" message={updateMutation.error.message} />
        ) : null}

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate();
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="settings-ws-name" className="block text-sm font-medium text-fg">
              Nome do workspace
            </label>
            <Input
              id="settings-ws-name"
              required
              minLength={2}
              maxLength={80}
              disabled={!canEdit || updateMutation.isPending}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-ws-desc" className="block text-sm font-medium text-fg">
              Descrição
            </label>
            <Textarea
              id="settings-ws-desc"
              maxLength={280}
              disabled={!canEdit || updateMutation.isPending}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-3">
            <Button
              type="submit"
              variant="primary"
              disabled={!canEdit || updateMutation.isPending}
            >
              {updateMutation.isPending ? "Salvando..." : "Salvar alterações"}
            </Button>
            {savedNotice ? (
              <span role="status" className="inline-flex items-center gap-1 text-xs text-success">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Alterações salvas
              </span>
            ) : null}
          </div>
        </form>
      </section>

      {/* Aparência */}
      <section className="vertex-card flex items-center justify-between gap-4 rounded-[var(--radius-panel)] p-6">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-fg">Tema da interface</h2>
          <p className="text-sm text-fg-secondary">
            Alterna entre modo claro e escuro preservando o Graph em Midnight.
          </p>
        </div>
        <ThemeToggle />
      </section>

      {/* Gráficos 3D (Vertex Graph) */}
      <section className="vertex-card space-y-3 rounded-[var(--radius-panel)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-fg">Gráficos 3D (Vertex Graph)</h2>
            <p className="text-sm text-fg-secondary">
              Modo Automático inicia em Balanced e ajusta conforme o tempo de quadro real do seu dispositivo.
            </p>
          </div>
          <div className="w-full sm:w-64">
            <Select
              aria-label="Perfil gráfico do Vertex Graph 3D"
              value={graphQuality}
              onChange={(e) => handleGraphQualityChange(e.target.value as QualityPreference)}
            >
              <option value="auto">Automático (recomendado)</option>
              <option value="ultra">{QUALITY_PROFILES.ultra.label} (DPR ≤ 1.75)</option>
              <option value="high">{QUALITY_PROFILES.high.label} (DPR ≤ 1.5)</option>
              <option value="balanced">{QUALITY_PROFILES.balanced.label} (DPR ≤ 1.25)</option>
              <option value="performance">{QUALITY_PROFILES.performance.label} (DPR ≤ 1.0)</option>
            </Select>
          </div>
        </div>
        {graphQuality === "ultra" ? (
          <p className="text-xs text-warning">
            O perfil Ultra manual pode elevar uso de GPU em dispositivos integrados. Volte para Automático se notar queda de fluidez.
          </p>
        ) : null}
      </section>

      {/* Privacidade e Consentimento IA */}
      <section className="vertex-card space-y-4 rounded-[var(--radius-panel)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-fg">Privacidade, IA externa e consumo</h2>
          <Badge tone={aiSettings.consentGranted ? "success" : "warning"}>
            {aiSettings.consentGranted ? "Consentimento concedido" : "IA externa desativada"}
          </Badge>
        </div>

        <p className="text-sm text-fg-secondary">
          Na modalidade gratuita do Google Gemini API, trechos enviados podem ser revisados por
          humanos e utilizados para melhorar modelos. Revogar interrompe imediatamente novos envios
          e limpa o cache de respostas do workspace (não apaga retroativamente dados já processados
          pelo provedor externo).
        </p>

        <div className="flex flex-wrap gap-2">
          <Badge
            tone={
              capabilities.storageMode === "vercel-blob"
                ? "success"
                : capabilities.storageMode === "local-dev"
                  ? "neutral"
                  : "warning"
            }
          >
            Armazenamento de arquivos:{" "}
            {capabilities.storageMode === "vercel-blob"
              ? "ativo (privado)"
              : capabilities.storageMode === "local-dev"
                ? "armazenamento local (dev)"
                : "indisponível (texto colado ativo)"}
          </Badge>
          <Badge tone={capabilities.aiConfigured ? "success" : "neutral"}>
            Geração IA: {capabilities.aiConfigured ? "disponível" : "indisponível no ambiente"}
          </Badge>
          <Badge>
            Cota IA hoje: {aiSettings.dailyQuestionsUsed}/{aiSettings.dailyQuestionsLimit}
          </Badge>
        </div>

        {aiSettingsMutation.isError ? (
          <ErrorBanner title="Erro ao atualizar privacidade" message={aiSettingsMutation.error.message} />
        ) : null}

        {canEdit ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {aiSettings.consentGranted ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={aiSettingsMutation.isPending}
                  onClick={() =>
                    aiSettingsMutation.mutate({
                      consentGranted: true,
                      embeddingsEnabled: !aiSettings.embeddingsEnabled,
                    })
                  }
                >
                  {aiSettings.embeddingsEnabled
                    ? "Desativar embeddings vetoriais"
                    : "Ativar embeddings vetoriais"}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={aiSettingsMutation.isPending}
                  onClick={() =>
                    aiSettingsMutation.mutate({
                      consentGranted: false,
                      embeddingsEnabled: false,
                    })
                  }
                >
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  Revogar consentimento IA
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                size="sm"
                disabled={aiSettingsMutation.isPending}
                onClick={() =>
                  aiSettingsMutation.mutate({
                    consentGranted: true,
                    embeddingsEnabled: false,
                  })
                }
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Autorizar IA externa (Gemini Free)
              </Button>
            )}
          </div>
        ) : null}
      </section>

      {/* Zona de perigo */}
      {canDelete ? (
        <section className="space-y-3 rounded-[var(--radius-panel)] border border-danger/35 bg-surface p-6">
          <h2 className="text-base font-semibold text-fg">Excluir workspace</h2>
          <p className="text-sm text-fg-secondary">
            Remove o workspace da sua lista ativa. Esta ação exige confirmação explícita.
          </p>
          <Button variant="danger" size="sm" onClick={() => setDeleteDialogOpen(true)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Excluir workspace
          </Button>
        </section>
      ) : null}

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent
          title="Confirmar exclusão do workspace"
          description={`Você está prestes a excluir "${workspace.name}". Fontes, blobs privados, trechos, embeddings, grafo, notas, documentos e canvas serão removidos. Backups automáticos do provedor de banco de dados (ex.: Neon PITR) seguem a política de retenção do serviço.`}
        >
          {deleteMutation.isError ? (
            <p className="mb-3 text-xs text-danger">{deleteMutation.error.message}</p>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              {deleteMutation.isPending ? "Excluindo..." : "Confirmar exclusão"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
