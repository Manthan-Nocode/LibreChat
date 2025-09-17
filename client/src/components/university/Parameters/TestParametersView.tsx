import React from 'react';

export default function TestParametersView() {
  return (
    <div className="h-full p-6">
      <h1 className="text-2xl font-bold">Test Parameters View</h1>
      <p className="mt-4">This is a simple test component to check if routing works.</p>
      <div className="mt-4 p-4 bg-blue-100 rounded-lg">
        <p>If you can see this, the routing is working but there's an issue with the ParametersPermissions component.</p>
      </div>
    </div>
  );
}