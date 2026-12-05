"use client";

import * as React from "react";
import { Dialog, DialogContent } from "@/design-system/primitives/dialog";
import { Button } from "@/design-system/primitives/button";
import { Input, Textarea } from "@/design-system/primitives/input";
import {
  NODE_KIND_LABELS,
  RELATION_KINDS,
  RELATION_KIND_LABELS,
  type GraphNodeDTO,
  type GraphRelationKind,
} from "../domain/types";

interface CreateConceptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nodes: GraphNodeDTO[];
  busy: boolean;
  error: string | null;
  onSubmit: (payload: {
    label: string;
    description: string | null;
    clusterKey: string | null;
    linkedNodeIds: string[];
  }) => void;
}

export function CreateConceptDialog({
  open,
  onOpenChange,
  nodes,
  busy,
  error,
  onSubmit,
}: CreateConceptDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Novo conceito no Graph"
        description="Crie um conceito real neste workspace e vincule-o opcionalmente a uma fonte ou entidade existente."
      >
        {open ? (
          <CreateConceptForm
            nodes={nodes}
            busy={busy}
            error={error}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CreateConceptForm({
  nodes,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  nodes: GraphNodeDTO[];
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: CreateConceptDialogProps["onSubmit"];
}) {
  const [label, setLabel] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [clusterKey, setClusterKey] = React.useState("conceitos");
  const [linkedNodeId, setLinkedNodeId] = React.useState("");

  return (
    <>
      {error ? <p className="mb-3 text-xs text-danger">{error}</p> : null}
      <form
        className="space-y-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({
            label: label.trim(),
            description: description.trim() ? description.trim() : null,
            clusterKey: clusterKey.trim() ? clusterKey.trim() : null,
            linkedNodeIds: linkedNodeId ? [linkedNodeId] : [],
          });
        }}
      >
        <div className="space-y-1">
          <label htmlFor="concept-label" className="block text-xs font-medium text-fg">
            Nome do conceito
          </label>
          <Input
            id="concept-label"
            required
            minLength={2}
            maxLength={80}
            placeholder="Ex.: Recuperação híbrida com evidência"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="concept-cluster" className="block text-xs font-medium text-fg">
            Agrupamento (cluster)
          </label>
          <Input
            id="concept-cluster"
            maxLength={60}
            placeholder="Ex.: metodologia, arquitetura, conceitos"
            value={clusterKey}
            onChange={(e) => setClusterKey(e.target.value)}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="concept-desc" className="block text-xs font-medium text-fg">
            Descrição (opcional)
          </label>
          <Textarea
            id="concept-desc"
            maxLength={400}
            rows={3}
            placeholder="Resumo objetivo da definição ou papel deste conceito na pesquisa."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {nodes.length > 0 ? (
          <div className="space-y-1">
            <label htmlFor="concept-link" className="block text-xs font-medium text-fg">
              Conectar inicialmente a (opcional)
            </label>
            <select
              id="concept-link"
              value={linkedNodeId}
              onChange={(e) => setLinkedNodeId(e.target.value)}
              className="h-10 w-full rounded-[var(--radius-control)] border border-border-control bg-surface px-3 text-sm text-fg"
            >
              <option value="">Sem vínculo inicial</option>
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  [{NODE_KIND_LABELS[n.kind]}] {n.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={busy || label.trim().length < 2}>
            {busy ? "Salvando..." : "Criar conceito"}
          </Button>
        </div>
      </form>
    </>
  );
}

interface CreateEdgeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nodes: GraphNodeDTO[];
  initialFromNodeId: string | null;
  busy: boolean;
  error: string | null;
  onSubmit: (payload: {
    fromNodeId: string;
    toNodeId: string;
    relationKind: GraphRelationKind;
  }) => void;
}

export function CreateEdgeDialog({
  open,
  onOpenChange,
  nodes,
  initialFromNodeId,
  busy,
  error,
  onSubmit,
}: CreateEdgeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Criar conexão manual"
        description="Relacione dois nós do workspace com status confirmado e indicador de origem manual."
      >
        {open ? (
          <CreateEdgeForm
            key={initialFromNodeId ?? "default"}
            nodes={nodes}
            initialFromNodeId={initialFromNodeId}
            busy={busy}
            error={error}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CreateEdgeForm({
  nodes,
  initialFromNodeId,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  nodes: GraphNodeDTO[];
  initialFromNodeId: string | null;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: CreateEdgeDialogProps["onSubmit"];
}) {
  const defaultFrom = initialFromNodeId ?? nodes[0]?.id ?? "";
  const [fromNodeId, setFromNodeId] = React.useState(defaultFrom);
  const [toNodeId, setToNodeId] = React.useState(
    () => nodes.find((n) => n.id !== defaultFrom)?.id ?? "",
  );
  const [relationKind, setRelationKind] = React.useState<GraphRelationKind>("manual_link");

  return (
    <>
      {error ? <p className="mb-3 text-xs text-danger">{error}</p> : null}
      <form
        className="space-y-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!fromNodeId || !toNodeId || fromNodeId === toNodeId) return;
          onSubmit({ fromNodeId, toNodeId, relationKind });
        }}
      >
        <div className="space-y-1">
          <label htmlFor="edge-from" className="block text-xs font-medium text-fg">
            Nó de origem
          </label>
          <select
            id="edge-from"
            required
            value={fromNodeId}
            onChange={(e) => {
              const nextFrom = e.target.value;
              setFromNodeId(nextFrom);
              if (nextFrom === toNodeId) {
                const fallbackTo = nodes.find((n) => n.id !== nextFrom)?.id ?? "";
                setToNodeId(fallbackTo);
              }
            }}
            className="h-10 w-full rounded-[var(--radius-control)] border border-border-control bg-surface px-3 text-sm text-fg"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                [{NODE_KIND_LABELS[n.kind]}] {n.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="edge-relation" className="block text-xs font-medium text-fg">
            Tipo de relação
          </label>
          <select
            id="edge-relation"
            value={relationKind}
            onChange={(e) => setRelationKind(e.target.value as GraphRelationKind)}
            className="h-10 w-full rounded-[var(--radius-control)] border border-border-control bg-surface px-3 text-sm text-fg"
          >
            {RELATION_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {RELATION_KIND_LABELS[kind] ?? kind}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="edge-to" className="block text-xs font-medium text-fg">
            Nó de destino
          </label>
          <select
            id="edge-to"
            required
            value={toNodeId}
            onChange={(e) => setToNodeId(e.target.value)}
            className="h-10 w-full rounded-[var(--radius-control)] border border-border-control bg-surface px-3 text-sm text-fg"
          >
            {nodes
              .filter((n) => n.id !== fromNodeId)
              .map((n) => (
                <option key={n.id} value={n.id}>
                  [{NODE_KIND_LABELS[n.kind]}] {n.label}
                </option>
              ))}
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={busy || !fromNodeId || !toNodeId || fromNodeId === toNodeId}
          >
            {busy ? "Conectando..." : "Confirmar conexão"}
          </Button>
        </div>
      </form>
    </>
  );
}
