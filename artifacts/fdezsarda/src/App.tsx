import { Layout } from "@/components/layout";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

import Dashboard from "@/pages/dashboard";
import Modules from "@/pages/modules";
import ModuleDetail from "@/pages/module-detail";
import Debts from "@/pages/debts";
import Payments from "@/pages/payments";
import Transactions from "@/pages/transactions";
import Accounts from "@/pages/accounts";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/modulos" component={Modules} />
        <Route path="/modulos/:slug" component={ModuleDetail} />
        <Route path="/deudas" component={Debts} />
        <Route path="/pagos" component={Payments} />
        <Route path="/movimientos" component={Transactions} />
        <Route path="/cuentas" component={Accounts} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;