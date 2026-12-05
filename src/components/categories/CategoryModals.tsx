"use client";

import React, { useState } from "react";
import { Modal, FormField, Input, Textarea } from "@/components/shared";
import { useCreateCategoryMutation, useCreateBrandMutation } from "@/redux/services/productApi";

interface CategoryModalsProps {
  showCatModal: boolean;
  onCloseCatModal: () => void;
  onCategoryCreated: () => void;
  showBrandModal: boolean;
  onCloseBrandModal: () => void;
  onBrandCreated: () => void;
}

export function CategoryModals({
  showCatModal,
  onCloseCatModal,
  onCategoryCreated,
  showBrandModal,
  onCloseBrandModal,
  onBrandCreated,
}: CategoryModalsProps) {
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [brandName, setBrandName] = useState("");
  const [brandDesc, setBrandDesc] = useState("");
  const [formError, setFormError] = useState("");
  const [createCategory, { isLoading: savingCat }] = useCreateCategoryMutation();
  const [createBrand, { isLoading: savingBrand }] = useCreateBrandMutation();
  const saving = savingCat || savingBrand;

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    try {
      const json = await createCategory({ name: catName, description: catDesc }).unwrap();
      if (!json.success) {
        throw new Error(json.message || "Failed to create category");
      }

      setCatName("");
      setCatDesc("");
      onCategoryCreated();
      onCloseCatModal();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        (err instanceof Error ? err.message : "Error creating category");
      setFormError(msg);
    }
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    try {
      const json = await createBrand({ name: brandName, description: brandDesc }).unwrap();
      if (!json.success) {
        throw new Error(json.message || "Failed to create brand");
      }

      setBrandName("");
      setBrandDesc("");
      onBrandCreated();
      onCloseBrandModal();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        (err instanceof Error ? err.message : "Error creating brand");
      setFormError(msg);
    }
  };

  return (
    <>
      <Modal
        isOpen={showCatModal}
        onClose={onCloseCatModal}
        title="Add Category"
        description="Create a new classification category for products"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          {formError && (
            <div className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700 border border-red-200">
              {formError}
            </div>
          )}
          <FormField label="Category Name" required>
            <Input
              required
              placeholder="e.g. Refrigerators, Televisions..."
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
            />
          </FormField>
          <FormField label="Description">
            <Textarea
              rows={2}
              placeholder="Optional notes or details..."
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onCloseCatModal}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-sky-600 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Category"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={showBrandModal}
        onClose={onCloseBrandModal}
        title="Add Brand"
        description="Create a new manufacturer or brand label"
      >
        <form onSubmit={handleCreateBrand} className="space-y-4">
          {formError && (
            <div className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700 border border-red-200">
              {formError}
            </div>
          )}
          <FormField label="Brand Name" required>
            <Input
              required
              placeholder="e.g. Walton, Marcel, Haier..."
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
            />
          </FormField>
          <FormField label="Description">
            <Textarea
              rows={2}
              placeholder="Brand information..."
              value={brandDesc}
              onChange={(e) => setBrandDesc(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onCloseBrandModal}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-sky-600 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Brand"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
