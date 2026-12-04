import { useEffect, useState } from "react";
import { Save, User } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";
import type { UserProfile } from "@/types";

export default function ProfilePage() {
  const { notify } = useToast();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("");
  const [organization, setOrganization] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .getProfile()
      .then((res) => {
        setProfile(res);
        setFullName(res.full_name ?? "");
        setRole(res.role);
        setOrganization(res.organization);
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateProfile({
        full_name: fullName,
        role,
        organization,
      });
      setProfile(updated);
      notify({ type: "success", title: "Profile updated" });
    } catch (err) {
      notify({
        type: "error",
        title: "Failed to update profile",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">User Profile</h1>
        <p className="mt-0.5 text-xs text-[#969BAA]">
          Manage your operator identity and engineering team details
        </p>
      </div>

      <Card>
        <CardHeader
          title="Operator Details"
          action={<User className="h-4 w-4 text-[#27D7C5]" />}
        />
        <CardBody>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#F5F6FA]">Email</label>
              <input className="input-field" value={profile?.email ?? ""} disabled />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#F5F6FA]">Full Name</label>
              <input
                className="input-field"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#F5F6FA]">Role</label>
              <input
                className="input-field"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#F5F6FA]">
                Organization
              </label>
              <input
                className="input-field"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                required
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={saving}>
                <Save className="h-4 w-4" />
                Save Profile
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
