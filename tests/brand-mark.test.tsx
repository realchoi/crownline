import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AppHeader } from "../src/app/AppHeader";
import { BrandMark } from "../src/components/BrandMark";

describe("BrandMark", () => {
  it("渲染金文王印矢量图形并保持装饰性无障碍属性", () => {
    const { container } = render(<BrandMark />);
    const svg = container.querySelector("svg.brand-mark");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
    expect(svg).toHaveAttribute("viewBox", "0 0 64 64");
    expect(svg?.querySelectorAll("path")).toHaveLength(5);
  });

  it("支持追加自定义 className", () => {
    const { container } = render(<BrandMark className="custom-mark" />);
    const svg = container.querySelector("svg.brand-mark");
    expect(svg).toHaveClass("brand-mark", "custom-mark");
  });

  it("在 AppHeader 中与标题同行渲染且不改变可访问标题文本", () => {
    render(<AppHeader />);
    const heading = screen.getByRole("heading", { level: 1, name: "Crownline · 王冠纪" });
    expect(heading.querySelector("svg.brand-mark")).not.toBeNull();
  });
});
