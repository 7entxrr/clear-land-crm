'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  IoCalendarClear,
  IoCall,
  IoCheckmark,
  IoDocumentText,
  IoMail,
  IoPersonAdd,
  IoPeople,
} from 'react-icons/io5';

const QuickActions = () => {
  const router = useRouter();

  const handleAddLead = () => {
    router.push('/leads?modal=add');
  };

  const handleScheduleMeeting = () => {
    router.push('/calendar?modal=add');
  };

  const handleCreateTask = () => {
    router.push('/tasks?modal=add');
  };

  const handleMakeCall = () => {
    router.push('/leads');
  };

  const handleAddNote = () => {
    router.push('/leads');
  };

  const actions = [
    { name: 'Add Lead', Icon: IoPersonAdd, color: 'bg-blue-500', onClick: handleAddLead },
    { name: 'Schedule Meeting', Icon: IoCalendarClear, color: 'bg-green-500', onClick: handleScheduleMeeting },
    { name: 'Create Task', Icon: IoCheckmark, color: 'bg-purple-500', onClick: handleCreateTask },
    { name: 'Send Email', Icon: IoMail, color: 'bg-orange-500', href: '/email' as const },
    { name: 'Make Call', Icon: IoCall, color: 'bg-red-500', onClick: handleMakeCall },
    { name: 'Add Note', Icon: IoDocumentText, color: 'bg-teal-500', onClick: handleAddNote },
    { name: 'Add Employee', Icon: IoPeople, color: 'bg-slate-600', href: '/employees' as const },
  ];

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6 mb-6">
      <h2 className="text-lg font-semibold text-gray-800 mb-4">Quick Actions</h2>
      <div className="grid grid-cols-3 md:grid-cols-6 xl:grid-cols-7 gap-4">
        {actions.map((action, index) => {
          const content = (
            <>
              <div className={`w-12 h-12 ${action.color} rounded-full flex items-center justify-center text-white text-xl mb-2`}>
                <action.Icon className="w-6 h-6" aria-hidden="true" />
              </div>
              <span className="text-sm text-gray-600">{action.name}</span>
            </>
          );

          if (action.href) {
            return (
              <Link
                key={index}
                href={action.href}
                className="flex flex-col items-center p-4 rounded-lg hover:bg-gray-50 transition-colors"
              >
                {content}
              </Link>
            );
          }

          return (
            <button
              key={index}
              type="button"
              onClick={action.onClick}
              className="flex flex-col items-center p-4 rounded-lg hover:bg-gray-50 transition-colors"
            >
              {content}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default QuickActions;
