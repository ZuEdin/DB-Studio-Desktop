import i18n from 'i18next';
import React, { useState } from 'react';
import { getAuthHeaders } from '../../../../stores/useAuthStore';
import { TeamMember, TeamProject } from '../types';
import {
  DEFAULT_AD_GROUP_MAPPINGS,
  DEFAULT_TEAM_MEMBERS,
  DEFAULT_TEAM_PROJECTS,
  ShowMessageFn,
} from './dbstudioDefaults';

interface UseDbstudioTeamParams {
  backendDetected: boolean;
  remoteServerUrl: string;
  showMessage: ShowMessageFn;
}

export function useDbstudioTeam({ backendDetected, remoteServerUrl, showMessage }: UseDbstudioTeamParams) {
  const [adConnected, setAdConnected] = useState<boolean>(true);
  const [adServerAddress, setAdServerAddress] = useState<string>('ldap://ads.firma.local:389');
  const [adBaseDn, setAdBaseDn] = useState<string>('DC=firma,DC=local');
  const [adServiceAccountUsername, setAdServiceAccountUsername] = useState<string>('');
  const [adServiceAccountPassword, setAdServiceAccountPassword] = useState<string>('');
  const [adGroupMappings, setAdGroupMappings] = useState(DEFAULT_AD_GROUP_MAPPINGS);

  const [teamProjects, setTeamProjects] = useState<TeamProject[]>(DEFAULT_TEAM_PROJECTS);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(DEFAULT_TEAM_MEMBERS);
  const [activeTeamProjectId, setActiveTeamProjectId] = useState<string>('proj_billing');

  const [inviteEmail, setInviteEmail] = useState<string>('');
  const [inviteName, setInviteName] = useState<string>('');
  const [inviteRole, setInviteRole] = useState<string>('Entwickler');
  const [editingMember, setEditingMember] = useState<any | null>(null);

  const [newProjName, setNewProjName] = useState<string>('');
  const [newProjDesc, setNewProjDesc] = useState<string>('');
  const [showNewProjModal, setShowNewProjModal] = useState<boolean>(false);
  const [showTeamChatModal, setShowTeamChatModal] = useState<boolean>(false);

  const handleAddTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;

    if (backendDetected) {
      try {
        const res = await fetch(`${remoteServerUrl}/api/team/members`, {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ email: inviteEmail, name: inviteName, role: inviteRole, source: 'Lokal' }),
        });
        if (res.ok) {
          const newMember = await res.json();
          setTeamMembers((prev) => [...prev, newMember]);
          setInviteEmail('');
          setInviteName('');
          showMessage('Mitglied hinzugefügt', `${newMember.name} wurde erfolgreich registriert.`, 'success');
        } else {
          const errData = await res.json();
          showMessage('Fehler', errData.error || 'Eintrag konnte nicht gespeichert werden.', 'error');
        }
      } catch {
        showMessage('Fehler', 'Verbindung zum Backend unterbrochen.', 'error');
      }
    } else {
      if (teamMembers.some((m) => m.email.toLowerCase() === inviteEmail.toLowerCase())) {
        showMessage('Fehler', 'Diese E-Mail existiert bereits im Team.', 'warning');
        return;
      }
      const newMember = {
        email: inviteEmail,
        name: inviteName || inviteEmail.split('@')[0],
        role: inviteRole,
        source: 'Lokal',
      };
      setTeamMembers((prev) => [...prev, newMember]);
      setInviteEmail('');
      setInviteName('');
      showMessage('Mitglied hinzugefügt', 'Teammitglied wurde lokal hinzugefügt.', 'success');
    }
  };

  const handleUpdateTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;

    if (backendDetected) {
      try {
        const res = await fetch(`${remoteServerUrl}/api/team/members/${encodeURIComponent(editingMember.email)}`, {
          method: 'PUT',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            name: inviteName,
            role: inviteRole,
            source: editingMember.source,
          }),
        });
        if (res.ok) {
          const updated = await res.json();
          setTeamMembers((prev) =>
            prev.map((m) => (m.email.toLowerCase() === editingMember.email.toLowerCase() ? updated : m))
          );
          setEditingMember(null);
          setInviteEmail('');
          setInviteName('');
          showMessage('Mitglied aktualisiert', `${updated.name} wurde erfolgreich aktualisiert.`, 'success');
        } else {
          const errData = await res.json();
          showMessage('Fehler', errData.error || 'Aktualisierung fehlgeschlagen.', 'error');
        }
      } catch {
        showMessage('Fehler', 'Verbindung zum Backend unterbrochen.', 'error');
      }
    } else {
      setTeamMembers((prev) =>
        prev.map((m) =>
          m.email.toLowerCase() === editingMember.email.toLowerCase()
            ? { ...m, name: inviteName, role: inviteRole }
            : m
        )
      );
      setEditingMember(null);
      setInviteEmail('');
      setInviteName('');
      showMessage('Mitglied aktualisiert', 'Teammitglied wurde lokal aktualisiert.', 'success');
    }
  };

  const handleDeleteTeamMember = async (email: string) => {
    if (!window.confirm(i18n.t('dialogText.confirm.removeMember', { email }))) return;

    if (backendDetected) {
      try {
        const res = await fetch(`${remoteServerUrl}/api/team/members/${encodeURIComponent(email)}`, {
          method: 'DELETE',
          headers: getAuthHeaders(),
        });
        if (res.ok) {
          setTeamMembers((prev) => prev.filter((m) => m.email.toLowerCase() !== email.toLowerCase()));
          if (editingMember && editingMember.email.toLowerCase() === email.toLowerCase()) {
            setEditingMember(null);
            setInviteEmail('');
            setInviteName('');
          }
          showMessage('Mitglied gelöscht', 'Teammitglied wurde erfolgreich entfernt.', 'success');
        } else {
          const errData = await res.json();
          showMessage('Fehler', errData.error || 'Löschen fehlgeschlagen.', 'error');
        }
      } catch {
        showMessage('Fehler', 'Verbindung zum Backend unterbrochen.', 'error');
      }
    } else {
      setTeamMembers((prev) => prev.filter((m) => m.email.toLowerCase() !== email.toLowerCase()));
      if (editingMember && editingMember.email.toLowerCase() === email.toLowerCase()) {
        setEditingMember(null);
        setInviteEmail('');
        setInviteName('');
      }
      showMessage('Mitglied gelöscht', 'Teammitglied wurde lokal entfernt.', 'success');
    }
  };

  const handleCreateTeamProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName) return;

    if (backendDetected) {
      try {
        const res = await fetch(`${remoteServerUrl}/api/team/projects`, {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ name: newProjName, description: newProjDesc }),
        });
        if (res.ok) {
          const newProj = await res.json();
          setTeamProjects((prev) => [...prev, newProj]);
          setActiveTeamProjectId(newProj.id);
          setNewProjName('');
          setNewProjDesc('');
          setShowNewProjModal(false);
          showMessage('Projekt Gestartet', `Das Team-Projekt '${newProj.name}' wurde erfolgreich initiiert.`, 'success');
        }
      } catch {
        showMessage('Fehler', 'Konnte Projekt nicht im Backend anlegen.', 'error');
      }
    } else {
      const newProj = {
        id: 'proj_' + Math.random().toString(36).substring(2, 9),
        name: newProjName,
        description: newProjDesc || 'Keine Beschreibung.',
        status: 'AKTIV',
        memberCount: 1,
      };
      setTeamProjects((prev) => [...prev, newProj]);
      setActiveTeamProjectId(newProj.id);
      setNewProjName('');
      setNewProjDesc('');
      setShowNewProjModal(false);
      showMessage('Projekt Gestartet', `Das Team-Projekt '${newProj.name}' wurde lokal gestartet.`, 'success');
    }
  };

  return {
    adConnected,
    setAdConnected,
    adServerAddress,
    setAdServerAddress,
    adBaseDn,
    setAdBaseDn,
    adServiceAccountUsername,
    setAdServiceAccountUsername,
    adServiceAccountPassword,
    setAdServiceAccountPassword,
    adGroupMappings,
    setAdGroupMappings,
    teamProjects,
    setTeamProjects,
    teamMembers,
    setTeamMembers,
    activeTeamProjectId,
    setActiveTeamProjectId,
    inviteEmail,
    setInviteEmail,
    inviteName,
    setInviteName,
    inviteRole,
    setInviteRole,
    editingMember,
    setEditingMember,
    newProjName,
    setNewProjName,
    newProjDesc,
    setNewProjDesc,
    showNewProjModal,
    setShowNewProjModal,
    showTeamChatModal,
    setShowTeamChatModal,
    handleAddTeamMember,
    handleUpdateTeamMember,
    handleDeleteTeamMember,
    handleCreateTeamProject,
  };
}
