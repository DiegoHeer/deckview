"use client";

import { Icon } from "@/components/icon";
import { typesText } from "@/lib/formats/registry";
import { useUpload } from "./upload-provider";

export function UploadButton() {
  const { pick } = useUpload();
  return (
    <button
      type="button"
      className="btn btn-primary"
      aria-label="Upload deck"
      data-tip={`Add a deck: ${typesText()}, up to 25 MB`}
      onClick={() => pick()}
    >
      <Icon name="up" />
      <span className="max-[640px]:hidden">Upload deck</span>
    </button>
  );
}
