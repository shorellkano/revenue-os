
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { Plus, Building2 } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";

type Brand = {
  id: string;
  name: string;
  logo_url: string | null;
  signup_target: number | null;
  workspace_id: string;
};

type Workspace = {
  id: string;
  name: string;
};

// Temporary compatibility layer for the live database schema.
const db = supabase as unknown as SupabaseClient;

export default function Brands() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [pageError, setPageError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const initialize = async () => {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          throw new Error("Please sign in to continue.");
        }

        const { data: memberships, error: memberError } =
          await db
            .from("team_members")
            .select("workspace_id")
            .eq("user_id", user.id)
            .eq("is_active", true);

        if (memberError) throw memberError;

        const ids = [
          ...new Set(
            (memberships ?? []).map(
              (member) => member.workspace_id
            )
          ),
        ];

        if (ids.length === 0) {
          throw new Error(
            "No active workspace membership found."
          );
        }

        const { data, error } = await db
          .from("workspaces")
          .select("id, name")
          .in("id", ids)
          .order("name");

        if (error) throw error;

        if (!data?.length) {
          throw new Error("No accessible workspace found.");
        }

        if (!cancelled) {
          setWorkspaces(data);
          setWorkspaceId(
            data.length === 1 ? data[0].id : ""
          );
        }
      } catch (error) {
        if (!cancelled) {
          setPageError(
            (error as { message?: string }).message ||
              "Unable to load your workspace."
          );
        }
      } finally {
        if (!cancelled) setInitializing(false);
      }
    };

    initialize();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!workspaceId) return;

    let cancelled = false;

    const loadBrands = async () => {
      setFetching(true);
      setPageError("");
      setBrands([]);

      try {
        const { data, error } = await db
          .from("brands")
          .select("*")
          .eq("workspace_id", workspaceId)
          .order("created_at");

        if (error) throw error;

        if (!cancelled) setBrands(data ?? []);
      } catch (error) {
        if (!cancelled) {
          setPageError(
            (error as { message?: string }).message ||
              "Unable to load brands."
          );
        }
      } finally {
        if (!cancelled) setFetching(false);
      }
    };

    loadBrands();

    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const handleCreate = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (!workspaceId || loading) return;

    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const logoUrl = String(
      form.get("logo_url") ?? ""
    ).trim();
    const target = Number(
      form.get("signup_target") || 0
    );

    if (
      !name ||
      !Number.isSafeInteger(target) ||
      target < 0 ||
      target > 2147483647
    ) {
      toast({
        title: "Invalid input",
        description:
          "Enter a brand name and a valid signup target.",
        variant: "destructive",
      });
      return;
    }

    if (logoUrl) {
      try {
        const url = new URL(logoUrl);

        if (!["http:", "https:"].includes(url.protocol)) {
          throw new Error("Invalid URL");
        }
      } catch {
        toast({
          title: "Invalid logo URL",
          description:
            "Enter a valid HTTP or HTTPS image URL.",
          variant: "destructive",
        });
        return;
      }
    }

    setLoading(true);

    try {
      const { data, error } = await db
        .from("brands")
        .insert({
          workspace_id: workspaceId,
          name,
          logo_url: logoUrl || null,
          signup_target: target,
        })
        .select()
        .single();

      if (error) throw error;

      setBrands((previous) => [...previous, data]);
      setOpen(false);

      toast({
        title: "Brand created",
        description: `${name} has been added successfully.`,
      });
    } catch (error) {
      toast({
        title: "Unable to create brand",
        description:
          (error as { message?: string }).message ||
          "An unexpected error occurred.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const canCreate =
    !!workspaceId &&
    !initializing &&
    !fetching &&
    !pageError;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Brands
          </h1>
          <p className="text-muted-foreground mt-1">
            Manage your portfolio brands.
          </p>
        </div>

        <Dialog
          open={open}
          onOpenChange={(value) => {
            if (!loading) setOpen(value);
          }}
        >
          <DialogTrigger asChild>
            <Button disabled={!canCreate}>
              <Plus className="h-4 w-4 mr-2" />
              Add Brand
            </Button>
          </DialogTrigger>

          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Brand</DialogTitle>
            </DialogHeader>

            <form
              onSubmit={handleCreate}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label htmlFor="name">Brand Name</Label>
                <Input
                  id="name"
                  name="name"
                  required
                  placeholder="Enter brand name"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="logo_url">
                  Logo URL (optional)
                </Label>
                <Input
                  id="logo_url"
                  name="logo_url"
                  type="url"
                  placeholder="https://..."
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="signup_target">
                  Signup Target
                </Label>
                <Input
                  id="signup_target"
                  name="signup_target"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="1000"
                />
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={loading || !canCreate}
              >
                {loading ? "Creating..." : "Create Brand"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {workspaces.length > 1 && (
        <div className="space-y-2">
          <Label htmlFor="workspace">Workspace</Label>
          <select
            id="workspace"
            className="w-full rounded-md border bg-background p-2"
            value={workspaceId}
            disabled={open || loading}
            onChange={(e) => {
              setBrands([]);
              setPageError("");
              setWorkspaceId(e.target.value);
            }}
          >
            <option value="">Select a workspace</option>
            {workspaces.map((workspace) => (
              <option
                key={workspace.id}
                value={workspace.id}
              >
                {workspace.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {initializing || fetching ? (
        <p className="text-muted-foreground">
          Loading your brands...
        </p>
      ) : pageError ? (
        <Card>
          <CardContent className="py-6 space-y-3">
            <p className="text-destructive">{pageError}</p>
            <Button
              variant="outline"
              onClick={() => window.location.reload()}
            >
              Try Again
            </Button>
          </CardContent>
        </Card>
      ) : !workspaceId ? (
        <p className="text-muted-foreground">
          Select a workspace to continue.
        </p>
      ) : brands.length === 0 ? (
        <Card className="border-dashed border-2 border-border">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Building2 className="h-12 w-12 text-muted-foreground/40 mb-4" />
            <h3 className="text-lg font-semibold mb-1">
              No brands yet
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              Create your first brand to start managing
              campaigns and tracking growth.
            </p>
            <Button onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Your First Brand
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brands.map((brand) => (
            <Card
              key={brand.id}
              className="border-border/50"
            >
              <CardHeader className="flex flex-row items-center gap-4">
                {brand.logo_url ? (
                  <img
                    src={brand.logo_url}
                    alt={brand.name}
                    className="h-12 w-12 rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary font-bold text-lg">
                    {brand.name[0]?.toUpperCase()}
                  </div>
                )}

                <div>
                  <CardTitle className="text-lg">
                    {brand.name}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Target:{" "}
                    {brand.signup_target?.toLocaleString() ?? 0}{" "}
                    signups
                  </p>
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
