import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { useShippingMode } from '../../context/shippingMode';
import {
  User, ShieldCheck, Smartphone, Lock, Tag, CreditCard, Users, MessageCircle, Activity, FileText, MapPin, ChevronRight, ShoppingCart, Truck, BookOpen,
} from 'lucide-react';

interface SettingsCard {
  title: string;
  description: string;
  icon: any;
  path: string;
}

const SETTINGS_CARDS: SettingsCard[] = [
  { title: 'Company Profile', description: 'Edit your company details', icon: User, path: '/user/profile' },
  { title: 'Pickup Address', description: 'Manage your saved pickup addresses', icon: MapPin, path: '/user/settings/pickup-address' },
  { title: 'Channels', description: 'Connect and manage your sales channels', icon: ShoppingCart, path: '/user/channels' },
  { title: 'Courier', description: 'Choose couriers and set delivery priority', icon: Truck, path: '/user/courier-setup' },
  { title: 'KYC', description: 'Manage KYC documents', icon: ShieldCheck, path: '/user/profile?tab=kyc' },
  { title: 'Change Password', description: 'Update your credentials', icon: Lock, path: '/user/settings/change-password' },
  { title: 'Two-Factor Authentication', description: 'Protect your login with an OTP on your mobile', icon: Smartphone, path: '/user/settings/two-factor' },
  { title: 'Label', description: 'Customize your labels', icon: Tag, path: '/user/settings/label' },
  { title: 'Invoice', description: 'Design your tax invoice: A4 / thermal, branding, fields', icon: CreditCard, path: '/user/settings/invoice' },
  { title: 'Invite & Earn', description: 'Invite your friends and earn rewards', icon: Users, path: '/user/referral' },
  { title: 'Notification Settings', description: 'Manage Notification for status update', icon: MessageCircle, path: '/user/notification' },
  { title: 'Webhook', description: 'Manage your webhooks and logs', icon: Activity, path: '/user/settings/webhook' },
  { title: 'Agreement', description: 'Read and accept platform agreements', icon: FileText, path: '/user/settings/agreement' },
  { title: 'Operational SOPs', description: 'Shipping, billing, dispute and claim rules and deadlines', icon: BookOpen, path: '/user/support/sop' },
];

// In the Cargo panel the Webhook page is the B2B API key + B2B webhooks page (pages/cargo/CargoApiWebhooks.tsx)
const CARGO_CARD_OVERRIDES: Record<string, Partial<SettingsCard>> = {
  '/user/settings/webhook': { title: 'API & Webhooks', description: 'B2B API key, shipment details and tracking webhooks' },
};

export function AdminSettingsHub() {
  const navigate = useNavigate();
  const { isCargo } = useShippingMode();
  const cards = isCargo ? SETTINGS_CARDS.map(c => ({ ...c, ...(CARGO_CARD_OVERRIDES[c.path] || {}) })) : SETTINGS_CARDS;

  return (
    <AdminLayout>
      <div className="max-w-[1400px] mx-auto pb-10">
        <h1 className="text-[20px] font-bold text-[#0F172A] mb-4">Settings</h1>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {cards.map((card, i) => {
            const Icon = card.icon;
            return (
              <motion.button
                key={card.title}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(i * 0.04, 0.3) }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => navigate(card.path)}
                className="group relative bg-white border border-[#E2E8F0] rounded-2xl p-5 text-left shadow-sm hover:border-[#00A86B] hover:shadow-[0_8px_24px_-8px_rgba(0,168,107,0.25)] transition-all"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#00A86B] to-[#007A4D] flex items-center justify-center shadow-sm">
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#CBD5E1] group-hover:text-[#00A86B] group-hover:translate-x-0.5 transition-all" />
                </div>
                <h3 className="text-[14px] font-semibold text-[#0F172A] mb-1">{card.title}</h3>
                <p className="text-[12px] font-normal text-[#64748B] leading-relaxed">{card.description}</p>
              </motion.button>
            );
          })}
        </div>
      </div>
    </AdminLayout>
  );
}
