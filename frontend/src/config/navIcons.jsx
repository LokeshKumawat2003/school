import {
  HiOutlineHome,
  HiOutlineVideoCamera,
  HiOutlineClipboardDocumentList,
  HiOutlineUsers,
  HiOutlineRectangleGroup,
  HiOutlineCalendarDays,
  HiTicket,
  HiOutlineDocumentText,
} from 'react-icons/hi2';

export const NAV_ICON_BY_PATH = {
  '/': HiOutlineHome,
  '/lectures': HiOutlineVideoCamera,
  '/assignments': HiOutlineClipboardDocumentList,
  '/users': HiOutlineUsers,
  '/classes': HiOutlineRectangleGroup,
  '/attendance': HiOutlineCalendarDays,
  '/support': HiTicket,
  '/exams': HiOutlineDocumentText,
};

export function NavIcon({ to, className = 'nav-icon' }) {
  const Icon = NAV_ICON_BY_PATH[to] || HiOutlineHome;
  return <Icon className={className} aria-hidden />;
}
