import React, { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { createHashRouter, RouterProvider } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { AuthProvider } from "./PrivateRouter/AuthContext.jsx";
import { AppLockProvider } from "./PrivateRouter/AppLockContext.jsx";
import { StoreProvider } from "./PrivateRouter/StoreContext.jsx";
import PrivateRoute from "./PrivateRouter/PrivateRouter.jsx";
import { AdminProvider } from "./PrivateRouter/AdminContext.jsx";
import { Toaster } from "react-hot-toast";
import Loader from "./Components/CommenComponents/Loader.jsx";

// Lazy Load Auth Components
const Login = React.lazy(() => import("./Components/Auth/Login.jsx"));
const Register = React.lazy(() => import("./Components/Auth/Register.jsx"));

// Lazy Load Admin Components
const AdminPanel = React.lazy(() => import("./Admin/AdminPanel.jsx"));
const Dashboard = React.lazy(() => import("./Admin/Dashboard.jsx"));

const AllExpensive = React.lazy(() => import("./Admin/Expensives/AllExpensive.jsx"));
const ExpenseDetails = React.lazy(() => import("./Admin/Expensives/ExpenseDetails.jsx"));
const Category = React.lazy(() => import("./Admin/Category/Category.jsx"));
const DiaryManagement = React.lazy(() => import("./Admin/Diary/DiaryManagement.jsx"));
const DiaryDetails = React.lazy(() => import("./Admin/Diary/DiaryDetails.jsx"));
const MemoriesManagement = React.lazy(() => import("./Admin/Memories/MemoriesManagement.jsx"));
const MemoryDetails = React.lazy(() => import("./Admin/Memories/MemoryDetails.jsx"));

const Users = React.lazy(() => import("./Admin/Customers/Users.jsx"));
const UserDetails = React.lazy(() => import("./Admin/Customers/UserDetails.jsx"));

const ErrorPage = React.lazy(() => import("./Admin/Pages/ErrorPage.jsx"));
const Transfer = React.lazy(() => import("./Admin/Tranfers/Transfer.jsx"));
const TransferDetails = React.lazy(() => import("./Admin/Tranfers/TransferDetails.jsx"));
const Income = React.lazy(() => import("./Admin/Income/Income.jsx"));
const IncomeDetails = React.lazy(() => import("./Admin/Income/IncomeDetails.jsx"));
const Reports = React.lazy(() => import("./Admin/Reports/Reports.jsx"));
const CalendarReminder = React.lazy(() => import("./Admin/Calender/CalendarReminder.jsx"));
const TodoList = React.lazy(() => import("./Admin/TodoList/TodoList.jsx"));
const Profile = React.lazy(() => import("./Admin/Customers/Profile.jsx"));
const SecuritySettings = React.lazy(() => import("./Admin/Securitys/Settings.jsx"));
const Settings = React.lazy(() => import("./Admin/Settings/Settings.jsx"));
const ProfileSettings = React.lazy(() => import("./Admin/Settings/Profile.jsx"));
const CodeSettings = React.lazy(() => import("./Admin/Settings/CodeSettings.jsx"));
const BackupManagement = React.lazy(() => import("./Admin/Backup/BackupManagement.jsx"));

const router = createHashRouter([
  {
    path: "/",
    element: <Login />,
    errorElement: <ErrorPage />,
  },
  { path: "/login", element: <Login /> },
  { path: "/register", element: <Register /> },
  {
    path: "/admin",
    element: (
      <PrivateRoute allowedRoles={["admin"]}>
        <AdminProvider>
          <AdminPanel />
        </AdminProvider>
      </PrivateRoute>
    ),
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: "products/category", element: <Category /> },
      { path: "expensive/all", element: <AllExpensive /> },
      { path: "expensive/all/:id", element: <ExpenseDetails /> },
      { path: "expensive/category", element: <Category /> },
      { path: "users/all", element: <Users initialTab="All" /> },
      { path: "users/all/:id", element: <UserDetails /> },
      { path: "users/new", element: <Users initialTab="New" /> },
      { path: "users/diary", element: <DiaryManagement /> },
      { path: "users/diary/:id", element: <DiaryDetails /> },
      { path: "users/memories", element: <MemoriesManagement /> },
      { path: "users/memories/:id", element: <MemoryDetails /> },
      { path: "more/income", element: <Income /> },
      { path: "more/income/:id", element: <IncomeDetails /> },
      { path: "more/transfer", element: <Transfer /> },
      { path: "more/transfer/:id", element: <TransferDetails /> },
      { path: "more/add", element: <Transfer /> },
      { path: "reports", element: <Reports /> },
      { path: "profile", element: <Profile /> },
      { path: "settings", element: <Settings /> },
      { path: "settings/profile", element: <ProfileSettings /> },
      { path: "code-settings", element: <CodeSettings /> },
      { path: "security", element: <SecuritySettings /> },
      { path: "backup", element: <BackupManagement /> },
      { path: "planner/calendar", element: <CalendarReminder /> },
      { path: "planner/reminders", element: <CalendarReminder /> },
      { path: "planner/todos", element: <TodoList /> },
    ],
  },
]);

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

const app = (
  <AuthProvider>
    <AppLockProvider>
      <StoreProvider>
        <Toaster
          position="top-right"
          reverseOrder={false}
          toastOptions={{
            duration: 4500,
            style: {
              zIndex: 99999,
              fontSize: "14px",
              fontWeight: 600,
            },
          }}
          containerStyle={{ zIndex: 99999 }}
        />
        <React.Suspense fallback={<Loader />}>
          <RouterProvider router={router} />
        </React.Suspense>
      </StoreProvider>
    </AppLockProvider>
  </AuthProvider>
);

createRoot(document.getElementById("root")).render(
  googleClientId ? (
    <GoogleOAuthProvider clientId={googleClientId}>{app}</GoogleOAuthProvider>
  ) : (
    app
  )
);
