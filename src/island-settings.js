import { invoke } from "@tauri-apps/api/core";

const isTauri = Boolean(window.__TAURI_INTERNALS__);

export function getGlassOpacityLabel(val) {
  if (val <= 20) return "Clear";
  if (val <= 50) return "Lightly tinted";
  if (val <= 79) return "Tinted";
  return "Dark";
}

function updateBlueSliderFill(slider, min, max, value) {
  if (!slider) return;
  const pct = ((value - min) / (max - min)) * 100;
  slider.style.background = `linear-gradient(to right, #0a84ff 0%, #0a84ff ${pct}%, #2c2c32 ${pct}%, #2c2c32 100%)`;
}

export function renderIslandSettings(config) {
  // Master toggle
  const masterSwitch = document.getElementById("islandMasterSwitch");
  const masterIcon = document.getElementById("islandMasterIcon");
  if (masterSwitch) {
    masterSwitch.classList.toggle("is-on", Boolean(config.island));
    masterSwitch.setAttribute("aria-checked", String(Boolean(config.island)));
  }
  if (masterIcon) {
    masterIcon.classList.toggle("is-on", Boolean(config.island));
  }

  // Segmented controls
  document.querySelectorAll("[data-seg-key]").forEach((group) => {
    const key = group.dataset.segKey;
    const val = config[key];
    group.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.segVal === val);
    });
  });

  // Selectable option cards (Size, Look)
  document.querySelectorAll("[data-card-key]").forEach((card) => {
    const key = card.dataset.cardKey;
    const val = card.dataset.cardVal;
    card.classList.toggle("selected", config[key] === val);
  });

  // Shape preview cards
  document.querySelectorAll("[data-shape-val]").forEach((card) => {
    card.classList.toggle("selected", config.island_shape === card.dataset.shapeVal);
  });

  // Conditional Scale row (Compact only)
  const scaleRow = document.getElementById("islandScaleRow");
  if (scaleRow) {
    scaleRow.classList.toggle("is-hidden", config.island_size !== "compact");
  }
  const scaleVal = Number(config.island_scale ?? 100);
  const scaleSlider = document.getElementById("islandScaleSlider");
  const scaleText = document.getElementById("islandScaleText");
  if (scaleSlider) {
    scaleSlider.value = String(scaleVal);
    updateBlueSliderFill(scaleSlider, 75, 135, scaleVal);
  }
  if (scaleText) {
    scaleText.textContent = `${scaleVal}%`;
  }

  // Conditional Hover Speed sub-row (On Hover only)
  const hoverRow = document.getElementById("islandHoverSpeedRow");
  if (hoverRow) {
    hoverRow.classList.toggle("is-hidden", config.island_open_mode !== "hover");
  }

  // Conditional Glass opacity row (Glass only)
  const glassRow = document.getElementById("islandGlassOpacityRow");
  if (glassRow) {
    glassRow.classList.toggle("is-hidden", config.island_look !== "glass");
  }
  const glassVal = Number(config.island_glass_opacity ?? 35);
  const glassSlider = document.getElementById("islandGlassSlider");
  const glassText = document.getElementById("islandGlassText");
  if (glassSlider) {
    glassSlider.value = String(glassVal);
    updateBlueSliderFill(glassSlider, 0, 100, glassVal);
  }
  if (glassText) {
    glassText.textContent = getGlassOpacityLabel(glassVal);
  }

  // Switches
  document.querySelectorAll("[data-switch-key]").forEach((btn) => {
    const key = btn.dataset.switchKey;
    const isOn = Boolean(config[key]);
    btn.classList.toggle("is-on", isOn);
    btn.setAttribute("aria-checked", String(isOn));
  });

  // Place button
  const placeBtn = document.getElementById("weatherPlaceBtn");
  if (placeBtn) {
    placeBtn.textContent = config.weather_place || "Current Location";
  }
}

export function setupIslandSettings(state, onLocalConfigUpdated) {
  const patchConfig = async (patch) => {
    Object.assign(state.config, patch);
    onLocalConfigUpdated();

    if (isTauri) {
      try {
        const updated = await invoke("save_island_settings", { patch });
        if (updated && typeof updated === "object") {
          state.config = { ...state.config, ...updated };
          onLocalConfigUpdated();
        }
      } catch (err) {
        console.error("Failed to save island setting:", err);
      }
    }
  };

  // Master toggle
  document.getElementById("islandMasterSwitch")?.addEventListener("click", () => {
    patchConfig({ island: !state.config.island });
  });

  // Segmented controls
  document.querySelectorAll("[data-seg-key]").forEach((group) => {
    const key = group.dataset.segKey;
    group.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        patchConfig({ [key]: btn.dataset.segVal });
      });
    });
  });

  // Option cards (Size, Look)
  document.querySelectorAll("[data-card-key]").forEach((card) => {
    card.addEventListener("click", () => {
      patchConfig({ [card.dataset.cardKey]: card.dataset.cardVal });
    });
  });

  // Shape cards
  document.querySelectorAll("[data-shape-val]").forEach((card) => {
    card.addEventListener("click", () => {
      patchConfig({ island_shape: card.dataset.shapeVal });
    });
  });

  // Sliders (update visual immediately on input, persist cleanly)
  const scaleSlider = document.getElementById("islandScaleSlider");
  scaleSlider?.addEventListener("input", () => {
    const val = Number(scaleSlider.value);
    state.config.island_scale = val;
    const scaleText = document.getElementById("islandScaleText");
    if (scaleText) scaleText.textContent = `${val}%`;
    updateBlueSliderFill(scaleSlider, 75, 135, val);
    patchConfig({ island_scale: val });
  });

  const glassSlider = document.getElementById("islandGlassSlider");
  glassSlider?.addEventListener("input", () => {
    const val = Number(glassSlider.value);
    state.config.island_glass_opacity = val;
    const glassText = document.getElementById("islandGlassText");
    if (glassText) glassText.textContent = getGlassOpacityLabel(val);
    updateBlueSliderFill(glassSlider, 0, 100, val);
    patchConfig({ island_glass_opacity: val });
  });

  // iOS switches
  document.querySelectorAll("[data-switch-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.switchKey;
      patchConfig({ [key]: !state.config[key] });
    });
  });

  // Place inline editor
  const placeBtn = document.getElementById("weatherPlaceBtn");
  const placeEditor = document.getElementById("weatherPlaceEditor");
  const placeInput = document.getElementById("weatherPlaceInput");
  const placeSaveBtn = document.getElementById("weatherPlaceSave");
  const placeAutoBtn = document.getElementById("weatherPlaceAuto");

  placeBtn?.addEventListener("click", () => {
    const open = !placeEditor.classList.contains("visible");
    placeEditor.classList.toggle("visible", open);
    if (open) {
      placeInput.value =
        state.config.weather_place === "Current Location"
          ? ""
          : state.config.weather_place || "";
      placeInput.focus();
    }
  });

  const commitPlace = () => {
    const val = placeInput.value.trim() || "Current Location";
    placeEditor.classList.remove("visible");
    patchConfig({ weather_place: val });
  };

  placeSaveBtn?.addEventListener("click", commitPlace);
  placeInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commitPlace();
    if (e.key === "Escape") placeEditor.classList.remove("visible");
  });
  placeAutoBtn?.addEventListener("click", () => {
    placeEditor.classList.remove("visible");
    patchConfig({ weather_place: "Current Location" });
  });
}
