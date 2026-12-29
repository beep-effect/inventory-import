/**
 * The People page, its team editor and the permissions a role may keep.
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const PeopleLabel = LiteralKit([
  "You",
  "OnlyAdmin",
  "KeepPerson",
  "AdminChoice",
  "EditorChoice",
  "ViewerChoice",
  "Person",
  "PeopleNoun",
  "SearchPeople",
  "Name",
  "Joined",
  "Nothing",
  "SearchBefore",
  "SearchAfter",
  "WithFilters",
  "ClearSearch",
  "ShowAll",
  "Nobody",
  "People",
  "Teams",
  "Roles",
  "Views",
  "TeamName",
  "Create",
  "Manage",
  "Rename",
  "Delete",
  "Keep",
  "DeleteHelp",
  "TeamHelp",
  "NoTeams",
  "AddSomeone",
  "Remove",
  "Members",
  "NoMembers",
  "Loading",
  "RolesHelp",
  "Define",
  "RoleName",
  "RoleHint",
  "Base",
  "Permissions",
  "PermissionHelp",
  "NoRoles",
  "Grant",
  "GrantHelp",
  "Revoke",
  "Admin",
  "Editor",
  "Viewer",
  "Organization",
  "Invitations",
  "UpdateOrganization",
  "DeleteOrganization",
  "CreateMember",
  "UpdateMember",
  "DeleteMember",
  "CreateInvitation",
  "CancelInvitation",
  "CreateTeam",
  "UpdateTeam",
  "DeleteTeam",
  "CreateRole",
  "ReadRole",
  "UpdateRole",
  "DeleteRole",
  "NoPermissions",
  "AddPerson",
  "AddHelp",
  "Email",
  "Role",
  "NotAdded",
  "Adding",
  "Add",
  "Dismiss",
  "Confirm",
  "DirectoryFailed",
  "PeopleFailed",
  "SetUpFailed",
  "ReadOnly",
  "PeopleCaption",
  "TableFailed",
  "ShowFailed"
]).pipe($I.annotate("PeopleLabel", { description: "Labels for people, teams and defined roles" }))

/** The actions and explanations on People. {@link peopleDetailBook} supplies counts and messages that name a person
 * or team.
 * @category constants
 */
export const peopleBook = {
  cases: PeopleLabel,
  en: {
    You: "(you)",
    OnlyAdmin: "Only admin",
    KeepPerson: "Keep",
    AdminChoice: "Admin: can manage people",
    EditorChoice: "Editor: can import",
    ViewerChoice: "Viewer: can look",
    Person: "person",
    PeopleNoun: "people",
    SearchPeople: "Search people",
    Name: "Name",
    Joined: "Joined",
    Nothing: "Nothing matches these filters.",
    SearchBefore: "Nothing matches “",
    SearchAfter: "”",
    WithFilters: " with these filters",
    ClearSearch: "Clear the search",
    ShowAll: "Show all",
    Nobody: "Nobody is here yet.",
    People: "People",
    Teams: "Teams",
    Roles: "Roles",
    Views: "People views",
    TeamName: "Team name",
    Create: "Create team",
    Manage: "Manage",
    Rename: "Rename",
    Delete: "Delete team",
    Keep: "Keep team",
    DeleteHelp: "The team will be deleted. Everyone on it stays in the organization.",
    TeamHelp:
      "A team is a group of people in this organization. It does not change who may see or change items and imports.",
    NoTeams: "No teams yet. Name one to group people.",
    AddSomeone: "Add someone",
    Remove: "Remove",
    Members: "Team members",
    NoMembers: "No one is on this team yet.",
    Loading: "Loading…",
    RolesHelp:
      "A defined role sits under admin, editor or viewer and can only take permissions away. The stored role stays one of those three.",
    Define: "Define role",
    RoleName: "Role name",
    RoleHint:
      "Start with a lowercase letter. Use up to 32 lowercase letters, digits or hyphens. The names admin, editor, viewer, owner and member are reserved.",
    Base: "Base role",
    Permissions: "Permissions",
    PermissionHelp: "Uncheck a permission to take it away.",
    NoRoles: "No defined roles yet.",
    Grant: "Grant a role",
    GrantHelp: "You can grant a role only to someone with the same base role.",
    Revoke: "Revoke",
    Admin: "Admin",
    Editor: "Editor",
    Viewer: "Viewer",
    Organization: "Organization",
    Invitations: "Invitations",
    UpdateOrganization: "Rename the organization",
    DeleteOrganization: "Delete the organization",
    CreateMember: "Add people",
    UpdateMember: "Change people’s roles",
    DeleteMember: "Remove people",
    CreateInvitation: "Invite people",
    CancelInvitation: "Cancel invitations",
    CreateTeam: "Create teams",
    UpdateTeam: "Edit teams",
    DeleteTeam: "Delete teams",
    CreateRole: "Define roles",
    ReadRole: "View roles",
    UpdateRole: "Edit roles",
    DeleteRole: "Delete roles",
    NoPermissions: "No organization permissions",
    AddPerson: "Add a person",
    AddHelp: "They sign up first. Then add them here by the email they used.",
    Email: "Email",
    Role: "Role",
    NotAdded: "Not added",
    Adding: "Adding",
    Add: "Add",
    Dismiss: "Dismiss",
    Confirm: "Confirm",
    DirectoryFailed: "Directory changes could not be loaded.",
    PeopleFailed: "The people could not be loaded",
    SetUpFailed: "Whether people can be changed could not be read",
    ReadOnly:
      "You can read this list but not change it. People can be changed once an operator has set up this organization.",
    PeopleCaption: "People in the organization",
    TableFailed: "The people table could not be drawn. Reload the page.",
    ShowFailed: "The people could not be shown. Reload the page."
  },
  es: {
    People: modelEntry({
      text: "Personas",
      sourceHash: "7db20897053bb2780b9b706e5505227b005de80c236e4a4836aab37a3a7bb298",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Teams: modelEntry({
      text: "Equipos",
      sourceHash: "1e1a1c078af2887a56987f6da6ffc8f9b98261c9b2b8910e3b9ee23f294e2007",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Roles: modelEntry({
      text: "Roles",
      sourceHash: "c25337055464f8d31fb1498bc94025cba5eae3b0e1cf07741f09f8b873d00103",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Views: modelEntry({
      text: "Vistas de personas",
      sourceHash: "fed636d8131d320f59e313acff5ffe32693adc436a00377d8597e70ef5cc56e4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TeamName: modelEntry({
      text: "Nombre del equipo",
      sourceHash: "0952fcc6feaa8268e818e856cb0d25bb9c2790e459800ea1021c9ca6c0356f10",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Create: modelEntry({
      text: "Crear equipo",
      sourceHash: "284ff194f8cf988472f2652885df3db950111f6ee79b96fde8d2c162cb6a42df",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Manage: modelEntry({
      text: "Administrar",
      sourceHash: "5a23444828db654a0eaef5f81aabe79432871f43f73ea888279b3ee212f98a7b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Rename: modelEntry({
      text: "Cambiar nombre",
      sourceHash: "3064d79a295cefe4b384b8fe5cb29fd6b06d7eb1ad94b8895f4148039d06b330",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Delete: modelEntry({
      text: "Eliminar equipo",
      sourceHash: "9ff59cd469c06e795a768cbdd3cd9dfd0e72cb01703b0779037a2d017aba0067",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Keep: modelEntry({
      text: "Conservar equipo",
      sourceHash: "4d4f8c9baf01ab1cfe60e9d5fc028501870017a63aa5fec18a88ece1ff2f5d2e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DeleteHelp: modelEntry({
      text: "Se eliminará el equipo. Todas las personas que lo integran seguirán en la organización.",
      sourceHash: "7460a31609fb0a44d2e074d59f5e8da57afbe90efc1a39f563167d7d098bf683",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TeamHelp: modelEntry({
      text: "Un equipo es un grupo de personas de esta organización. No cambia quién puede ver o modificar artículos e importaciones.",
      sourceHash: "8f6bd3f73ffecd208ab050c771e6975e2968e439b8d3f5a35a782e935ddc8e07",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NoTeams: modelEntry({
      text: "Todavía no hay equipos. Asigne un nombre para agrupar a las personas.",
      sourceHash: "4245989dbaaff2e864cdd82584e142800f0987b8f7ea0a126c7ff72ad66b5eeb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    AddSomeone: modelEntry({
      text: "Agregar a una persona",
      sourceHash: "d3d4644a91b176e389aedb06ec50950486d746ca190fb7267795ec70ab3de314",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Remove: modelEntry({
      text: "Quitar",
      sourceHash: "c3812fc4acb861d5182fc2b8155f327f736fbe5e5eb86a7bd7afcb6dc5497282",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Members: modelEntry({
      text: "Miembros del equipo",
      sourceHash: "74156382383b39d14d4b01e523b4d20764d9c1e90ed4e98958687210d49583d0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NoMembers: modelEntry({
      text: "Todavía no hay nadie en este equipo.",
      sourceHash: "a250a10eb5fa2752a6a0457dd2fe75ab782d3bf8ab937d304253eb32064d51c4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Loading: modelEntry({
      text: "Cargando…",
      sourceHash: "ba3bbbe10d8bef66441c88536ce7b8e724e2829b59a3da658654f4961cd61ae5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RolesHelp: modelEntry({
      text: "Un rol definido se ubica debajo de admin, editor o viewer y solo puede quitar permisos. El rol guardado sigue siendo uno de estos tres.",
      sourceHash: "2306918cd270cfb9888e5b58ea3f50b6f81f42a1efac6129196202787dd0247b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Define: modelEntry({
      text: "Definir rol",
      sourceHash: "3384a88ac6c3a1bd3d6e21f3c10edbce5f099e7caaa24527a5f759aabbe6c0d9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RoleName: modelEntry({
      text: "Nombre del rol",
      sourceHash: "82c784ca1c4ccf6592d4e8daa8b4d2f004800ee04ef0670abb0808c5fe050c1d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RoleHint: modelEntry({
      text: "Comience con una letra minúscula. Use hasta 32 letras minúsculas, dígitos o guiones. Los nombres admin, editor, viewer, owner y member están reservados.",
      sourceHash: "29c3d786a8a452677961e01f17dc318b6fccd5d77f076e71101fd6b94deaed67",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Base: modelEntry({
      text: "Rol base",
      sourceHash: "33551d66efcd283ea0312a2db433a13c0eadeed8c2719f90425a50ce3cec8d4b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Permissions: modelEntry({
      text: "Permisos",
      sourceHash: "abccc78cc93c07931feccfbd0665c003373b48334fd8d4cf5c6d0c714e68f26e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PermissionHelp: modelEntry({
      text: "Desmarque un permiso para quitarlo.",
      sourceHash: "c2592b53fda81c77e8bed672aee2fe9860fce30eb9ee8886e32c6f6151fcf1ce",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NoRoles: modelEntry({
      text: "Todavía no hay roles definidos.",
      sourceHash: "08c41a6733c3875f9e43ef7091fd730b5e1d169ee0b50e1fcf613225479434a2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Grant: modelEntry({
      text: "Conceder un rol",
      sourceHash: "63d25c19c9852cba8ef1e57a601cf55a9675a87fc6092f2d71b62b50a7f1097f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    GrantHelp: modelEntry({
      text: "Solo puede conceder un rol a alguien que tenga el mismo rol base.",
      sourceHash: "e383074fb26ae99ff00ff3d5453a0c4988be9e206c80c3076b9b295bee3f7fab",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Revoke: modelEntry({
      text: "Revocar",
      sourceHash: "87e6d00bbf53ec5ae251de23ace84d5cf01c69deae04cfff08a5fe353a9853bb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Admin: modelEntry({
      text: "Administrador",
      sourceHash: "c1c224b03cd9bc7b6a86d77f5dace40191766c485cd55dc48caf9ac873335d6f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Editor: modelEntry({
      text: "Editor",
      sourceHash: "936a161c39314b0540fe7415d2ad16cadb631568c4ebc57d6cff60f14edc099d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Viewer: modelEntry({
      text: "Visualizador",
      sourceHash: "678bfa6af48b17cde7e32964ff2a268394373b68af81109ce7c42fc1dff25a02",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Organization: modelEntry({
      text: "Organización",
      sourceHash: "d764d42592fc968709b4c6c25c6e6b77919295dfce2c57ead02bedac5ddb3218",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Invitations: modelEntry({
      text: "Invitaciones",
      sourceHash: "14210e691c877f6338e6d6cb29e38ab22e9400ff20e8b4c0bd25d72efc9e0131",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UpdateOrganization: modelEntry({
      text: "Cambie el nombre de la organización",
      sourceHash: "0e39e0eccced30a7ef7458a7297476d6ad9cb7d260bf9cb2f14370f903899504",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DeleteOrganization: modelEntry({
      text: "Elimine la organización",
      sourceHash: "fe028ee1a25a20d8a38a7795e5ca1aedcc4690bb0170d4ede5643af071499ea5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CreateMember: modelEntry({
      text: "Agregue personas",
      sourceHash: "6e5e1e137765681a69199286e5b2276d9b65f7fe8831e8594f2ab9b2010bfc33",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UpdateMember: modelEntry({
      text: "Cambie los roles de las personas",
      sourceHash: "135307e21ce34e8528d0b73ac9efdfd77f8549460a5f72bc4e677e6ac38d456e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DeleteMember: modelEntry({
      text: "Quite personas",
      sourceHash: "23bd08953699635549721a72db9a3313f93fe8e6869297fa5d1d2b3f9f7745fe",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CreateInvitation: modelEntry({
      text: "Invite a personas",
      sourceHash: "27bf0f2d3f3f549002f193566e19b010a40b80c1a5564cf65a80d83f2f2c0462",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CancelInvitation: modelEntry({
      text: "Cancelar invitaciones",
      sourceHash: "9bb4ef6e62d3f00b1d6556dc4226b01c662089061be359613a9f3d54c4d6b126",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CreateTeam: modelEntry({
      text: "Crear equipos",
      sourceHash: "0ff8ad9ba4196530e8f087ab1fa9828fd55ae93d41be33be957921118c07a1f8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UpdateTeam: modelEntry({
      text: "Editar equipos",
      sourceHash: "a575c5b4e460c6e8cd38df9b33d5fa83b2987047000195a3b7e7929a18f29dc4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DeleteTeam: modelEntry({
      text: "Eliminar equipos",
      sourceHash: "1d049ca34fa2a4c482b7196f2af13371b2c2ee96bed346206a3fbf7af4afc0f2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CreateRole: modelEntry({
      text: "Definir roles",
      sourceHash: "f57a510a3d684c0f911d9a6dfdbc01426768b0d2f1e6b7ef66ce2a2255cdabeb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ReadRole: modelEntry({
      text: "Ver roles",
      sourceHash: "baa2809b34eb3b4e242d268e597fa3335722d02cf5fc3cea89ea73efc123dcdc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UpdateRole: modelEntry({
      text: "Editar roles",
      sourceHash: "3b3489d07a9e1563db6c2c4e937a294aaad89cdf2510e3679d1afd2b6c409917",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DeleteRole: modelEntry({
      text: "Eliminar roles",
      sourceHash: "62abfce7d44d777ff5d095182b94496acf7143cc056027c15da3cb0d60e40ead",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NoPermissions: modelEntry({
      text: "No hay permisos de organización",
      sourceHash: "2c289199794a5dfe373d17f47d0fec7a495a3e00a8a3f8bfcff05680609ab596",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    AddPerson: modelEntry({
      text: "Añadir una persona",
      sourceHash: "200395f505e59939da79c7164381fc1f1e98c857615656e87ef17f148d96a313",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    AddHelp: modelEntry({
      text: "Primero deben registrarse. Después, añádalos aquí con el correo electrónico que utilizaron.",
      sourceHash: "89078167b2e82a2ef3c0d416aa177e4d509dff69c1492c442d5ed168d3d0ffea",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Email: modelEntry({
      text: "Correo electrónico",
      sourceHash: "969ccbd3cf6300ecd5c880459d81ae9027df7517563184a1b8b15282db230621",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Role: modelEntry({
      text: "Rol",
      sourceHash: "14736a2eb9f4159f4b6b86f192c3c222243fd9659aadf2ecc0139e3d72bed85c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NotAdded: modelEntry({
      text: "No agregado",
      sourceHash: "2460c620beba135235a334667d1424ff4c01e29b42466be06ace299f03cfd57e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Adding: modelEntry({
      text: "Agregando",
      sourceHash: "0a6691ef373d7074a74a8db710e4a7b8fa07205e7bb67e176bfa13bf5b1db88b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Add: modelEntry({
      text: "Agregar",
      sourceHash: "9fd728c66c9a256b121472dabf32a34317aed01d8427d70ec830289cf23a7cc8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Dismiss: modelEntry({
      text: "Descartar",
      sourceHash: "48845bff334a50a59aaecf499f28a7a24c3b4b891b8b18a9f1169ad8e8a6b261",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Confirm: modelEntry({
      text: "Confirmar",
      sourceHash: "eebdd24a77d9ad32222660c07777163bf5f6732df2b172351f3f8d5783e4f529",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DirectoryFailed: modelEntry({
      text: "No se pudieron cargar los cambios del directorio.",
      sourceHash: "95444d83be3e69a963c1bd5954722f73a8f57151af2822336f9ba11fca6c2b4f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PeopleFailed: modelEntry({
      text: "No se pudieron cargar las personas",
      sourceHash: "4a11ae94f36679be1aef8f7c69b1887ff205bb1f7d6835a4786cbbe3dba4ebc5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SetUpFailed: modelEntry({
      text: "No se pudo leer si las personas se pueden cambiar",
      sourceHash: "1bc935e9f198722dd3c74f6132612149824fd6768856b4aa7a34c7070e641d88",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-29",
      reviewed: false
    }),
    ReadOnly: modelEntry({
      text: "Puede leer esta lista, pero no cambiarla. Las personas se podrán cambiar cuando un operador haya configurado esta organización.",
      sourceHash: "3ac39130d9f6191e488593d9d3b2936a99789cb4aba50a6a8ed23a58769e1ebc",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-29",
      reviewed: false
    }),
    PeopleCaption: modelEntry({
      text: "Personas de la organización",
      sourceHash: "36ec8e5bd754d47f0c0ca04be00bed4abc24564482177effc73766e9f81571a6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TableFailed: modelEntry({
      text: "No se pudo dibujar la tabla de personas. Recargue la página.",
      sourceHash: "e7a745a6abc1db308b3bf6f9c3ad82eaa91a08c74030d288e2f15f8a68a2395e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ShowFailed: modelEntry({
      text: "No se pudieron mostrar las personas. Recargue la página.",
      sourceHash: "916486364c5809e916b24aa8dacf6a0e67940b95cf84cb54e6c04735a5e25b78",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    You: modelEntry({
      text: "(usted)",
      sourceHash: "d1eb47c7757662c8610c7f80bda382d39eee60bf5652a6749657dafd820d9421",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OnlyAdmin: modelEntry({
      text: "Solo administrador",
      sourceHash: "332909a52cac1faf3eeb10ff5318dca34916c2d69ac6c630967ad82c41a9d223",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    KeepPerson: modelEntry({
      text: "Mantener",
      sourceHash: "183f00f483d3844e875d26eac74c676054383aef38ed5a8e4d1505ef21008585",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    AdminChoice: modelEntry({
      text: "Administrador: puede gestionar personas",
      sourceHash: "5145969efbf4d4f5c01dfbdc441b6738bc0b20e4516a5de0a40ba6e3bb78d59b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    EditorChoice: modelEntry({
      text: "Editor: puede importar",
      sourceHash: "4ede54b97f047129453d69937d05cfa8205e6882a5adafd7eafdd5cd3c7642e0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ViewerChoice: modelEntry({
      text: "Visualizador: puede ver",
      sourceHash: "0459a1c714ba2d5c19871bf7c10a6dc137cbb3a021b124b87cc48a24c1564a00",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Person: modelEntry({
      text: "persona",
      sourceHash: "38a81e87e79631e602bf5fbd307ce2fcd382b1670c585ea09032aac778a80531",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PeopleNoun: modelEntry({
      text: "personas",
      sourceHash: "c9022680f888674e2b2274758755bfa07dea729b68d71cde5c521ed70ef261bf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SearchPeople: modelEntry({
      text: "Buscar personas",
      sourceHash: "8a7e7f1bc5631e13086496f82dd85cdc001d3998c7417d4919a2d7720ba149ee",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Name: modelEntry({
      text: "Nombre",
      sourceHash: "dcd1d5223f73b3a965c07e3ff5dbee3eedcfedb806686a05b9b3868a2c3d6d50",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Joined: modelEntry({
      text: "Fecha de incorporación",
      sourceHash: "69318b0c6a928e7e61624740d7382f513070ab28aa832b1da1d5e16995ae6a8b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Nothing: modelEntry({
      text: "No hay nada que coincida con estos filtros.",
      sourceHash: "7094992d89fe72c03a3790976e62aa36d6b0d681aa75725f52f9dea57b19ec53",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SearchBefore: modelEntry({
      text: "No hay ningún resultado para “",
      sourceHash: "fd6075a12012a2ccdee63af726d756a343844eeca236190cc7ff47d00f4e0679",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SearchAfter: modelEntry({
      text: "”",
      sourceHash: "4b6b1bf3818d4e6c9c4358f2232f37dda97af9f651937ebc08864b2739fe29d9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WithFilters: modelEntry({
      text: " con estos filtros",
      sourceHash: "1fda94da56b65fb932725279fef28e4ad01b0491f553a9dfe7052eb38c121935",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ClearSearch: modelEntry({
      text: "Borre la búsqueda",
      sourceHash: "155b1af205f464f581d0cc1f5ff7fbe35af79229e2438a5abc1aef1cabaa0601",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ShowAll: modelEntry({
      text: "Mostrar todo",
      sourceHash: "2150d8df37e489573fb8f0f19ef89d2eda2ba4b49b3beb36333e5096a99a6dc0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Nobody: modelEntry({
      text: "Todavía no hay nadie aquí.",
      sourceHash: "766c5af425aba159b82599c6062edafe6dc978126a1ec73ff904e21dfd17715a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof PeopleLabel>

const name = S.String.annotateKey({ description: "The person or team this action affects" })
const count = S.Natural.annotateKey({ description: "How many people belong to this organization" })
const PeopleDetail = S.TaggedUnion({
  RoleOf: { name },
  OnlyAdminHelp: { name },
  RemovePerson: { name },
  RemoveAction: { name },
  LoseAccess: { name },
  Count: { count },
  ManageTeam: { name },
  DeleteTeam: { name },
  AddToTeam: { name },
  RemoveFromTeam: { name },
  Holds: { name, role: S.String.annotateKey({ description: "The defined role granted to this person" }) }
}).pipe($I.annotate("PeopleDetail", { description: "Messages naming the selected person or team" }))

/** The count and actions that name the selected person or team. {@link peopleBook} supplies the labels that need
 * neither a count nor a name.
 * @category constants
 */
export const peopleDetailBook = {
  cases: PeopleDetail,
  en: {
    RoleOf: "Role of {$name}",
    OnlyAdminHelp: "{$name} is the only admin. Make someone else an admin first.",
    RemovePerson: "Remove {$name}?",
    RemoveAction: "Removes {$name} from the organization",
    LoseAccess: "They lose access to {$name} at once. Their account and what they imported stay.",
    Count: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$count} person}}\n* {{{$count} people}}",
    ManageTeam: "Manage {$name}",
    DeleteTeam: "Delete {$name}?",
    AddToTeam: "Add someone to {$name}",
    RemoveFromTeam: "Remove {$name} from the team",
    Holds: "{$name} holds {$role}"
  },
  es: {
    Count: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$count} persona}}\n* {{{$count} personas}}",
      sourceHash: "d0e9506d05a7a9acb4741258ca59603a368b4f78f1b764f960d5c6a6dba753a7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ManageTeam: modelEntry({
      text: "Gestionar {$name}",
      sourceHash: "1a9c0df9b7bdecac6212d4ed0072d98829560d6f5dc6807b2e254a5401eb92c8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DeleteTeam: modelEntry({
      text: "¿Eliminar {$name}?",
      sourceHash: "97a8b3bb904e1cb98b951b2824c4f157ac37567d20788256e2b4a5c5f60a02e8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    AddToTeam: modelEntry({
      text: "Añadir a alguien a {$name}",
      sourceHash: "5536faa08de22cbc11b382febdd267b06e1ac61e8504fe39e37aeff2dfeeb265",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RemoveFromTeam: modelEntry({
      text: "Quitar a {$name} del equipo",
      sourceHash: "b31117371c12cbda17dc5b1e81b61c434dce7036cfd9444f2bd66ae70cc332ff",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Holds: modelEntry({
      text: "{$name} ocupa el rol de {$role}",
      sourceHash: "0d16e975aa51f89f57728da8018803a81c0b947b3af8cbb45ecf2ad3f25db9f0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RoleOf: modelEntry({
      text: "Rol de {$name}",
      sourceHash: "8223ed24b0b403aece650909687916a0eeb07f876cead83c6f64e22a008a3d55",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OnlyAdminHelp: modelEntry({
      text: "{$name} es el único administrador. Primero asigne el rol de administrador a otra persona.",
      sourceHash: "a163fa4a38e7657886caab59e25be6ed32f88c9bae342df75e68bcf173e15521",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RemovePerson: modelEntry({
      text: "¿Eliminar a {$name}?",
      sourceHash: "4682c8018b8231c0cfbfa21632e6ebc67f9f806ae410a111f95d2c94f2d2df55",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RemoveAction: modelEntry({
      text: "Quita a {$name} de la organización",
      sourceHash: "4079d4815ab4133ae50c472acc6b7ae235c75bd0b0ed143ff3d68a43e9f3e151",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    LoseAccess: modelEntry({
      text: "Perderán el acceso a {$name} de inmediato. Su cuenta y lo que importaron se mantienen.",
      sourceHash: "6988d5f85f6f4701ec4c7f8e3489f1974deb66a5cb4d53f0d661541aed909a3d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof PeopleDetail>
