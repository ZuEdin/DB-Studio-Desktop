import React, { useState } from 'react';
import { BackendConfig } from '../../../types/index';
import { useBridgeStore } from '../../../stores/useBridgeStore';
import { ActiveConfigCard } from './deploy/ActiveConfigCard';
import { CoreOpsGroups } from './deploy/CoreOpsGroups';
import { CloudBridgeGroups } from './deploy/CloudBridgeGroups';
import { EcosystemRibbonGroups } from './deploy/EcosystemRibbonGroups';
import { DeploySettingsModal } from './deploy/DeploySettingsModal';

interface DeployTabProps {
  onAction: (action: string) => void;
  backendConfig: BackendConfig;
  setBackendConfig: (config: BackendConfig) => void;
  onOpenSettings: () => void;
}

export const DeployTab: React.FC<DeployTabProps> = ({
  onAction,
  backendConfig,
  setBackendConfig,
  onOpenSettings,
}) => {
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const { config: bridgeConfig, isOnline: isBridgeOnline } = useBridgeStore();

  const isRelayBridge =
    bridgeConfig.host.includes('.php') ||
    bridgeConfig.useCustomPort === false ||
    (bridgeConfig.host.startsWith('https://') &&
      !bridgeConfig.host.includes('127.0.0.1') &&
      !bridgeConfig.host.includes('localhost'));
  const bridgeLabelText = isRelayBridge ? 'PHP Relay' : `Port ${bridgeConfig.port || 5050}`;

  return (
    <div className="flex gap-3 items-center h-full relative">
      <ActiveConfigCard
        backendConfig={backendConfig}
        onOpenSettingsModal={() => setShowSettingsModal(true)}
      />

      <CoreOpsGroups onAction={onAction} />

      <CloudBridgeGroups
        onAction={onAction}
        backendConfig={backendConfig}
        isBridgeOnline={isBridgeOnline}
        isRelayBridge={isRelayBridge}
        bridgeLabelText={bridgeLabelText}
      />

      <EcosystemRibbonGroups onAction={onAction} />

      {showSettingsModal && (
        <DeploySettingsModal
          backendConfig={backendConfig}
          setBackendConfig={setBackendConfig}
          onClose={() => setShowSettingsModal(false)}
          onOpenSettings={onOpenSettings}
        />
      )}
    </div>
  );
};
