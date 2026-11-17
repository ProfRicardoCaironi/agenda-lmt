import Icon from "./Icon";

export default function DeviceIcon({ type, name }) {
  const phoneNames = /galaxy|motorola|xiaomi|redmi|iphone|celular/i;
  const iconName =
    type === "Celular" || (!type && phoneNames.test(name || ""))
      ? "phone"
      : "notebook";

  return <Icon name={iconName} />;
}
