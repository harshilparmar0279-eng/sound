import { invoke } from "@tauri-apps/api/core";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

export const KEYCAP_CHARACTERS = [
  { id: "michael", name: "Michael", bg: "#27272a", side: "#18181b", top: "#323238", face: "#f4f4f5" },
  { id: "mochi", name: "Mochi", bg: "#e7e2d8", side: "#bfb8ab", top: "#f4efe6", face: "#1c1917" },
  { id: "basil", name: "Basil", bg: "#b5c7ad", side: "#8ca183", top: "#c9d9c2", face: "#1c1917" },
  { id: "luna", name: "Luna", bg: "#c8b8e8", side: "#9e8bc7", top: "#d9ccf2", face: "#1c1917" },
  { id: "penny", name: "Penny", bg: "#e6b394", side: "#bf8869", top: "#f1c8af", face: "#1c1917" },
  { id: "finn", name: "Finn", bg: "#2c5584", side: "#1e3d61", top: "#386ba6", face: "#f4f4f5" },
];

const PROFILE_LABELS = {
  office: "Office",
  retro: "Retro",
  thocky: "Thocky",
  clicky: "Clicky",
};

let appStateRef = null;
let renderCallbackRef = null;

function saveKeysPatch(patch) {
  if (!appStateRef) return;
  appStateRef.config = { ...appStateRef.config, ...patch };
  if ("keys_sound_enabled" in patch) appStateRef.config.keys = patch.keys_sound_enabled;
  if ("keys" in patch) appStateRef.config.keys_sound_enabled = patch.keys;
  if (renderCallbackRef) renderCallbackRef();

  if (isTauri) {
    invoke("save_island_settings", { patch }).catch((err) => {
      console.error("Failed to save Keys settings:", err);
    });
  }
}

function keycapToyHtml(char) {
  return `
    <div class="keycap-toy" style="--cap-bg:${char.bg};--cap-side:${char.side};--cap-top:${char.top};--cap-face:${char.face};">
      <div class="keycap-toy-inner">
        <span class="keycap-eyes"><span class="keycap-eye"></span><span class="keycap-eye"></span></span>
        <span class="keycap-smile"></span>
      </div>
    </div>`;
}

export function renderKeysSettings(cfg) {
  if (!cfg) return;
  const enabled = Boolean(cfg.keys_sound_enabled || cfg.keys);
  const profile = cfg.keys_profile || "retro";
  const profLabel = PROFILE_LABELS[profile] || "Retro";

  const masterCard = document.getElementById("keysMasterCard");
  const masterIcon = document.getElementById("keysMasterIcon");
  const masterSwitch = document.getElementById("keysMasterSwitch");
  const masterSub = document.getElementById("keysMasterSub");
  const soundGroup = document.getElementById("keysSoundGroup");
  if (masterCard) masterCard.classList.toggle("keys-card-on", enabled);
  if (masterIcon) masterIcon.classList.toggle("keys-on", enabled);
  if (masterSwitch) {
    masterSwitch.classList.toggle("on", enabled);
    masterSwitch.setAttribute("aria-checked", enabled ? "true" : "false");
  }
  if (masterSub) {
    masterSub.textContent = enabled ? `On · ${profLabel}` : "Off";
  }
  if (soundGroup) {
    soundGroup.classList.toggle("is-hidden", !enabled);
  }

  document.querySelectorAll("[data-keys-profile]").forEach((card) => {
    card.classList.toggle("selected", card.dataset.keysProfile === profile);
  });

  const volSlider = document.getElementById("keysVolumeSlider");
  if (volSlider && document.activeElement !== volSlider) {
    volSlider.value = String(cfg.keys_volume ?? 75);
  }

  const relSwitch = document.getElementById("keysReleaseSwitch");
  if (relSwitch) {
    const relOn = Boolean(cfg.keys_sound_on_release);
    relSwitch.classList.toggle("on", relOn);
    relSwitch.setAttribute("aria-checked", relOn ? "true" : "false");
  }

  const petOn = Boolean(cfg.pet_enabled);
  const charId = cfg.pet_character || "mochi";
  const charObj = KEYCAP_CHARACTERS.find((c) => c.id === charId) || KEYCAP_CHARACTERS[1];

  const petAvatar = document.getElementById("keysPetHeaderAvatar");
  if (petAvatar) petAvatar.innerHTML = keycapToyHtml(charObj);

  const petTitle = document.getElementById("keysPetTitle");
  if (petTitle) petTitle.textContent = charObj.name;

  const petSub = document.getElementById("keysPetSub");
  if (petSub) {
    if (!petOn) {
      petSub.textContent = "A keycap that types along with you";
    } else if ((cfg.pet_best_wpm || 0) > 0) {
      petSub.textContent = `Best: ${cfg.pet_best_wpm} WPM`;
    } else {
      petSub.textContent = "Type for a while to set a record";
    }
  }

  const petSwitch = document.getElementById("keysPetSwitch");
  if (petSwitch) {
    petSwitch.classList.toggle("on", petOn);
    petSwitch.setAttribute("aria-checked", petOn ? "true" : "false");
  }

  document.getElementById("keysPetExpandRow")?.classList.toggle("is-hidden", !petOn);
  const dragHint = document.getElementById("keysPetDragHint");
  if (dragHint) dragHint.textContent = `Hold and drag ${charObj.name} anywhere.`;

  document.querySelectorAll("[data-pet-char]").forEach((opt) => {
    opt.classList.toggle("selected", opt.dataset.petChar === charId);
  });
}

export function setupKeysSettings(appState, renderAllConfigUI) {
  appStateRef = appState;
  renderCallbackRef = renderAllConfigUI;

  const petGrid = document.getElementById("keysPetGrid");
  if (petGrid) {
    petGrid.innerHTML = KEYCAP_CHARACTERS.map(
      (c) => `
      <button class="keys-pet-option" data-pet-char="${c.id}" type="button">
        ${keycapToyHtml(c)}
        <span class="keys-pet-name">${c.name}</span>
      </button>`
    ).join("");

    petGrid.querySelectorAll("[data-pet-char]").forEach((opt) => {
      opt.addEventListener("click", () => {
        saveKeysPatch({ pet_character: opt.dataset.petChar });
      });
    });
  }

  document.getElementById("keysMasterSwitch")?.addEventListener("click", () => {
    const next = !(appState.config.keys_sound_enabled || appState.config.keys);
    saveKeysPatch({ keys_sound_enabled: next, keys: next });
  });

  document.querySelectorAll("[data-keys-profile]").forEach((card) => {
    card.addEventListener("click", () => {
      const profile = card.dataset.keysProfile;
      saveKeysPatch({ keys_profile: profile });
      if (isTauri) {
        invoke("preview_key_sound", {
          profile,
          volume: appState.config.keys_volume ?? 75,
        }).catch(console.error);
      }
    });
  });

  const volSlider = document.getElementById("keysVolumeSlider");
  volSlider?.addEventListener("input", () => {
    saveKeysPatch({ keys_volume: Number(volSlider.value) });
  });

  document.getElementById("keysReleaseSwitch")?.addEventListener("click", () => {
    saveKeysPatch({ keys_sound_on_release: !appState.config.keys_sound_on_release });
  });

  document.getElementById("keysPetSwitch")?.addEventListener("click", () => {
    saveKeysPatch({ pet_enabled: !appState.config.pet_enabled });
  });
}
