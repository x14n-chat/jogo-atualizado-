// Máquina de estados do pulo, independente de geometria e de THREE.
// A arena integra a posição vertical; aqui só cuidamos de velocidade e timers.
export const JUMP = Object.freeze({ speed: 7.2, gravity: -24, coyote: 0.12, buffer: 0.14, cut: 0.45, fallBoost: 1.35 });

export function createJumpState() {
  return { v: 0, grounded: true, coyote: 0, buffer: 0 };
}

// Chamado no keydown de espaço; o pedido fica válido por 140 ms.
export function requestJump(state) {
  state.buffer = JUMP.buffer;
}

// Soltar cedo corta a subida; a gravidade fica 20% mais forte na queda.
export function stepJump(state, dt, held) {
  state.buffer = Math.max(0, state.buffer - dt);
  state.coyote = Math.max(0, state.coyote - dt);
  if (!held && state.v > JUMP.speed * JUMP.cut) state.v = JUMP.speed * JUMP.cut;
  const gravity = JUMP.gravity * (state.v < 0 ? JUMP.fallBoost : 1);
  state.v += gravity * dt;
  if (state.buffer > 0 && (state.grounded || state.coyote > 0)) {
    state.v = JUMP.speed;
    state.grounded = false;
    state.coyote = 0;
    state.buffer = 0;
    return { jumped: true };
  }
  return { jumped: false };
}

// Retorna true apenas na transição ar -> chão (usado para o feedback de aterrissagem).
export function groundContact(state) {
  const landed = !state.grounded && state.v <= 0;
  state.v = 0;
  state.grounded = true;
  state.coyote = 0;
  return landed;
}

// Prepara o coyote time quando o avatar deixa o chão sem pular (ex.: futuras bordas).
export function leftGround(state) {
  if (state.grounded) {
    state.grounded = false;
    state.coyote = JUMP.coyote;
  }
}
