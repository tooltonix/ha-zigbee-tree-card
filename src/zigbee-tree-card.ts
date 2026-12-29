import { html, LitElement } from 'lit';

// Placeholder so that the build works; will be replaced by the real card.
class ZigbeeTreeCard extends LitElement {
  override render() {
    return html`zigbee-tree-card`;
  }
}

customElements.define('zigbee-tree-card', ZigbeeTreeCard);
