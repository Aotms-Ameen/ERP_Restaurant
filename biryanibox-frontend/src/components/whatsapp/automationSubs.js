// The automation sub-navigation lives in its own tiny module so the Dashboard
// can render the sidebar from it without statically importing the WhatsApp
// feature bundle. WhatsAppAutomation itself is lazy-loaded when the tab opens.
import {
  LayoutDashboard, Inbox as InboxIcon, Megaphone, FileText, Bot, Sparkles, BarChart3,
  MessageCircle, Users, Store, Contact,
} from 'lucide-react';

export const AUTOMATION_SUBS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'inbox', label: 'Inbox', icon: InboxIcon },
  { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { id: 'leads', label: 'Leads', icon: Contact },
  { id: 'templates', label: 'Templates', icon: FileText },
  { id: 'chatbots', label: 'Chat bots', icon: Bot },
  { id: 'assistant', label: 'AI Assistant', icon: Sparkles },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { id: 'team', label: 'Team & Permission', icon: Users },
  { id: 'profile', label: 'Business Profile', icon: Store },
];
