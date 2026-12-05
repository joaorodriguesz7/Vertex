import type { CameraPose, InteractionState } from "../types";

export interface InteractionMachineSnapshot {
  state: InteractionState;
  selectedNodeId: string | null;
  inspectorOpen: boolean;
  savedPose: CameraPose | null;
  activeFlightId: number;
}

export type InteractionEvent =
  | { type: "SELECT_NODE"; nodeId: string; currentPose: CameraPose }
  | { type: "FLIGHT_STARTED"; flightId: number }
  | { type: "FLIGHT_COMPLETED"; flightId: number; openInspector?: boolean }
  | { type: "USER_CAMERA_INTERACT" }
  | { type: "OPEN_INSPECTOR" }
  | { type: "CLOSE_INSPECTOR" }
  | { type: "REQUEST_RETURN" }
  | { type: "RETURN_COMPLETED"; flightId: number }
  | { type: "RESET_OVERVIEW" }
  | { type: "ESCAPE" };

export const INITIAL_INTERACTION_SNAPSHOT: InteractionMachineSnapshot = {
  state: "overview",
  selectedNodeId: null,
  inspectorOpen: false,
  savedPose: null,
  activeFlightId: 0,
};

/**
 * Máquina de estados pura de interação 3D (CREATIVE_ENGINEERING.md):
 * overview -> selecting -> flying -> focused -> inspecting -> returning -> overview
 */
export function transitionInteractionMachine(
  current: InteractionMachineSnapshot,
  event: InteractionEvent,
): InteractionMachineSnapshot {
  switch (event.type) {
    case "SELECT_NODE": {
      // Salva pose anterior apenas ao sair da visão geral (preserva pose original ao pular entre nós)
      const savedPose =
        current.state === "overview" || !current.savedPose
          ? event.currentPose
          : current.savedPose;

      return {
        state: "selecting",
        selectedNodeId: event.nodeId,
        inspectorOpen: current.inspectorOpen,
        savedPose,
        activeFlightId: current.activeFlightId + 1,
      };
    }

    case "FLIGHT_STARTED": {
      if (event.flightId !== current.activeFlightId) return current;
      return {
        ...current,
        state: "flying",
      };
    }

    case "FLIGHT_COMPLETED": {
      if (event.flightId !== current.activeFlightId) return current;
      const openInspector = event.openInspector ?? true;
      return {
        ...current,
        state: openInspector ? "inspecting" : "focused",
        inspectorOpen: openInspector,
      };
    }

    case "USER_CAMERA_INTERACT": {
      // Orbit/pan/zoom cancelam voo imediatamente e devolvem controle ao usuário
      if (current.state === "flying" || current.state === "selecting") {
        return {
          ...current,
          state: current.selectedNodeId ? (current.inspectorOpen ? "inspecting" : "focused") : "overview",
          activeFlightId: current.activeFlightId + 1,
        };
      }
      if (current.state === "returning") {
        return {
          ...current,
          state: "overview",
          activeFlightId: current.activeFlightId + 1,
        };
      }
      return current;
    }

    case "OPEN_INSPECTOR": {
      if (!current.selectedNodeId) return current;
      return {
        ...current,
        state: "inspecting",
        inspectorOpen: true,
      };
    }

    case "CLOSE_INSPECTOR": {
      return {
        ...current,
        state: current.selectedNodeId ? "focused" : "overview",
        inspectorOpen: false,
      };
    }

    case "REQUEST_RETURN": {
      return {
        state: "returning",
        selectedNodeId: null,
        inspectorOpen: false,
        savedPose: current.savedPose,
        activeFlightId: current.activeFlightId + 1,
      };
    }

    case "RETURN_COMPLETED": {
      if (event.flightId !== current.activeFlightId) return current;
      return {
        state: "overview",
        selectedNodeId: null,
        inspectorOpen: false,
        savedPose: null,
        activeFlightId: current.activeFlightId,
      };
    }

    case "RESET_OVERVIEW": {
      return {
        state: "returning",
        selectedNodeId: null,
        inspectorOpen: false,
        savedPose: null,
        activeFlightId: current.activeFlightId + 1,
      };
    }

    case "ESCAPE": {
      // Esc cancela voo ativo ou fecha inspector/retorna à pose anterior
      if (current.state === "flying" || current.state === "selecting") {
        return {
          ...current,
          state: current.selectedNodeId ? "focused" : "overview",
          activeFlightId: current.activeFlightId + 1,
        };
      }
      if (current.state === "inspecting") {
        return {
          ...current,
          state: "focused",
          inspectorOpen: false,
        };
      }
      if (current.state === "focused" || current.selectedNodeId) {
        return {
          state: "returning",
          selectedNodeId: null,
          inspectorOpen: false,
          savedPose: current.savedPose,
          activeFlightId: current.activeFlightId + 1,
        };
      }
      return current;
    }
  }
}
