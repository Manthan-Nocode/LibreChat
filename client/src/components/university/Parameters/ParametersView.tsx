import React from 'react';
// import ParametersPermissions from '~/components/Admin/ParametersPermissions';

export default function ParametersView() {
  return (
    <div className="h-full p-6">
      <h1 className="text-2xl font-bold">Parameters Permissions Admin</h1>
      <p className="mt-4">This is the parameters permissions management panel.</p>
      <div className="mt-4 p-4 bg-green-100 rounded-lg">
        <p>If you can see this, the routing is working. The component is being loaded.</p>
      </div>
      {/* <ParametersPermissions /> */}
    </div>
  );
}