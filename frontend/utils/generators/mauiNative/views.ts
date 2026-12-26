import { Table, BackendConfig, VirtualFile, Query, SelectQuery, Report, Relationship } from '../../../types/index';
import { isNumericInput, toPascalCase, toCamelCase, resolveType } from '../common';
import { executeSelectQuery } from '../../../features/queries/utils/queryExecution';

export const generateMauiNativeViews = (
  tables: Table[],
  config: BackendConfig,
  namespace: string,
  root: string,
  queries: Query[] = [],
  reports: Report[] = [],
  relationships: Relationship[] = []
): VirtualFile[] => {
  const files: VirtualFile[] = [];
  const selectQueries = (queries || []).filter((q): q is SelectQuery => q.type === 'SELECT');

  // 1. AppShell.xaml & AppShell.xaml.cs
  const shellItems = tables.map(t => {
    const className = toPascalCase(t.name);
    return `    <ShellContent
        Title="${t.name}"
        ContentTemplate="{DataTemplate views:${className}ListPage}"
        Route="${toCamelCase(t.name)}" />`;
  }).join('\n');

  const appShellXaml = `<Shell
    x:Class="${namespace}.AppShell"
    xmlns="http://schemas.microsoft.com/dotnet/2021/maui"
    xmlns:x="http://schemas.microsoft.com/winfx/2009/xaml"
    xmlns:views="clr-namespace:${namespace}.Views"
    Shell.FlyoutBehavior="Flyout"
    Title="${config.projectName} MAUI Native">

    <Shell.FlyoutHeader>
        <Grid BackgroundColor="{StaticResource AppPrimary}" HeightRequest="150" Padding="20">
            <VerticalStackLayout VerticalOptions="End">
                <Label Text="${config.projectName}" FontSize="24" TextColor="{StaticResource AppOnPrimary}" FontAttributes="Bold" />
                <Label Text="Native .NET MAUI App" FontSize="14" TextColor="{StaticResource AppOnPrimary}" />
            </VerticalStackLayout>
        </Grid>
    </Shell.FlyoutHeader>

    <ShellContent
        Title="Dashboard"
        ContentTemplate="{DataTemplate views:DashboardPage}"
        Route="dashboard" />

${shellItems}
${selectQueries.length > 0 ? `    <ShellContent
        Title="Abfragen"
        ContentTemplate="{DataTemplate views:QueriesPage}"
        Route="queries" />` : ''}
${reports.length > 0 ? `    <ShellContent
        Title="Berichte"
        ContentTemplate="{DataTemplate views:ReportsPage}"
        Route="reports" />` : ''}

</Shell>`;

  const appShellCs = `using Microsoft.Maui.Controls;

namespace ${namespace}
{
    public partial class AppShell : Shell
    {
        public AppShell()
        {
            InitializeComponent();
        }
    }
}`;
  files.push({ name: 'AppShell.xaml', path: `${root}/AppShell.xaml`, content: appShellXaml, language: 'xml' });
  files.push({ name: 'AppShell.xaml.cs', path: `${root}/AppShell.xaml.cs`, content: appShellCs, language: 'csharp' });

  // 2. DashboardPage (MainPage replacement / starting screen)
  let dashboardCards = '';
  tables.forEach(t => {
      const className = toPascalCase(t.name);
      dashboardCards += `
                <Border StrokeShape="RoundRectangle 8" BackgroundColor="White" Padding="15" Margin="0,0,0,10">
                    <Grid ColumnDefinitions="*, Auto">
                        <VerticalStackLayout Grid.Column="0">
                            <Label Text="${t.name}" FontSize="18" FontAttributes="Bold" TextColor="#2C3E50" />
                            <Label Text="Tabellen-Einträge verwalten" FontSize="12" TextColor="Gray" />
                        </VerticalStackLayout>
                        <Button Grid.Column="1" Text="Öffnen" Clicked="NavigateTo${className}Command" BackgroundColor="{StaticResource AppPrimary}" TextColor="{StaticResource AppOnPrimary}" HeightRequest="40" VerticalOptions="Center" />
                    </Grid>
                </Border>`;
  });

  const dashboardPageXaml = `<ContentPage
    x:Class="${namespace}.Views.DashboardPage"
    xmlns="http://schemas.microsoft.com/dotnet/2021/maui"
    xmlns:x="http://schemas.microsoft.com/winfx/2009/xaml"
    Title="Dashboard"
    BackgroundColor="#F4F6F9">

    <ScrollView>
        <VerticalStackLayout Padding="20" Spacing="15">
            <Border StrokeShape="RoundRectangle 12" BackgroundColor="White" Padding="20" StrokeThickness="0">
                <VerticalStackLayout Spacing="10">
                    <Label Text="Willkommen bei ${config.projectName}" FontSize="26" FontAttributes="Bold" TextColor="{StaticResource AppAccent}" />
                    <Label Text="Diese cross-platform Client-App läuft vollkommen nativ auf Ihrem Gerät unter Verwendung von .NET MAUI XAML Steuerelementen." FontSize="14" TextColor="#555" />
                    
                    <BoxView HeightRequest="1" BackgroundColor="#E0E0E0" Margin="0,10" />

                    <Grid ColumnDefinitions="*, *" ColumnSpacing="15">
                        <VerticalStackLayout Grid.Column="0" Spacing="5">
                            <Label Text="Offline-First Modus" FontAttributes="Bold" FontSize="16" TextColor="#27AE60" />
                            <Label Text="Daten werden standardmäßig lokal in einer performanten, offline-fähigen JSON-Datei abgespeichert." FontSize="12" TextColor="Gray" />
                        </VerticalStackLayout>
                        <VerticalStackLayout Grid.Column="1" Spacing="5">
                            <Label Text="Schnittstellen-Umschalter" FontAttributes="Bold" FontSize="16" TextColor="#2980B9" />
                            <Label Text="Unten können Sie die Schnittstelle jederzeit auf Online (REST API) oder Offline umschalten." FontSize="12" TextColor="Gray" />
                        </VerticalStackLayout>
                    </Grid>
                </VerticalStackLayout>
            </Border>

            <!-- Storage Selection Control -->
            <Border StrokeShape="RoundRectangle 8" BackgroundColor="#EAECEE" Padding="15">
                <Grid ColumnDefinitions="*, Auto" RowDefinitions="Auto, Auto">
                    <VerticalStackLayout Grid.Column="0">
                        <Label Text="Datenquelle auswählen" FontAttributes="Bold" FontSize="14" TextColor="#2C3E50" />
                        <Label x:Name="StatusLabel" Text="Aktiver Modus: Offline" FontSize="12" TextColor="Gray" />
                    </VerticalStackLayout>
                    <HorizontalStackLayout Grid.Column="1" Spacing="10" VerticalOptions="Center">
                        <Button x:Name="BtnOffline" Text="Offline (Lokal)" Clicked="OnOfflineClicked" BackgroundColor="#27AE60" TextColor="White" />
                        <Button x:Name="BtnOnline" Text="Online (API)" Clicked="OnOnlineClicked" BackgroundColor="Gray" TextColor="White" />
                    </HorizontalStackLayout>
                </Grid>
            </Border>

            <Label Text="Verfügbare Tabellen" FontSize="20" FontAttributes="Bold" TextColor="#2C3E50" Margin="0,10,0,0" />

            ${dashboardCards}

        </VerticalStackLayout>
    </ScrollView>
</ContentPage>`;

  const dashboardPageCs = `using System;
using Microsoft.Maui.Controls;
using ${namespace}.Services;

namespace ${namespace}.Views
{
    public partial class DashboardPage : ContentPage
    {
        private readonly StorageServiceManager _storageManager;

        public DashboardPage()
        {
            InitializeComponent();
            _storageManager = Handler?.MauiContext?.Services.GetService<StorageServiceManager>() 
                ?? App.Current?.Handler?.MauiContext?.Services.GetService<StorageServiceManager>()!;
            
            UpdateStatusUI();
        }

        protected override void OnAppearing()
        {
            base.OnAppearing();
            UpdateStatusUI();
        }

        private void OnOfflineClicked(object sender, EventArgs e)
        {
            _storageManager.SetStorageType("Offline");
            UpdateStatusUI();
        }

        private void OnOnlineClicked(object sender, EventArgs e)
        {
            _storageManager.SetStorageType("API");
            UpdateStatusUI();
        }

        private void UpdateStatusUI()
        {
            if (_storageManager == null) return;
            StatusLabel.Text = $"Aktiver Modus: {_storageManager.CurrentService.BackendName}";
            
            if (_storageManager.CurrentService is JsonFileStorageService)
            {
                BtnOffline.BackgroundColor = Color.FromArgb("#27AE60");
                BtnOnline.BackgroundColor = Color.FromArgb("#BDC3C7");
            }
            else
            {
                BtnOffline.BackgroundColor = Color.FromArgb("#BDC3C7");
                BtnOnline.BackgroundColor = Color.FromArgb("#2980B9");
            }
        }

        ${tables.map(t => `
        private async void NavigateTo${toPascalCase(t.name)}Command(object sender, EventArgs e)
        {
            await Shell.Current.GoToAsync("//${toCamelCase(t.name)}");
        }`).join('\n')}
    }
}`;

  files.push({ name: 'DashboardPage.xaml', path: `${root}/Views/DashboardPage.xaml`, content: dashboardPageXaml, language: 'xml' });
  files.push({ name: 'DashboardPage.xaml.cs', path: `${root}/Views/DashboardPage.xaml.cs`, content: dashboardPageCs, language: 'csharp' });

  // 3. Table Pages (List and Detail views for each table!)
  tables.forEach(table => {
      const className = toPascalCase(table.name);
      
      // Detail Page Form inputs
      let entryInputs = '';
      let saveBindings = '';
      let loadFields = '';

      table.fields.forEach(f => {
          const propName = toPascalCase(f.name);
          if (f.isPrimaryKey) {
              entryInputs += `            <Label Text="${propName} (Primärschlüssel)" FontSize="12" TextColor="Gray" />
            <Entry x:Name="Txt${propName}" IsReadOnly="True" Margin="0,0,0,15" BackgroundColor="#EAECEE" />\n`;
              loadFields += `            Txt${propName}.Text = Item != null ? Item.${propName}.ToString() : "0";\n`;
          } else {
              if (f.type === 'BOOLEAN') {
                  entryInputs += `            <HorizontalStackLayout Spacing="10" Margin="0,0,0,15">
                <CheckBox x:Name="Chk${propName}" />
                <Label Text="${propName}" VerticalOptions="Center" />
            </HorizontalStackLayout>\n`;
                  loadFields += `            Chk${propName}.IsChecked = Item != null && (Item.${propName} == true);\n`;
                  saveBindings += `            Item.${propName} = Chk${propName}.IsChecked;\n`;
              } else if (isNumericInput(f.type)) {
                  const csType = resolveType(f, 'csharp');
                  entryInputs += `            <Label Text="${propName}" FontSize="12" TextColor="Gray" />
            <Entry x:Name="Txt${propName}" Keyboard="Numeric" Margin="0,0,0,15" />\n`;
                  loadFields += `            Txt${propName}.Text = Item != null ? (Convert.ToString(Item.${propName}) ?? "0") : "0";\n`;
                  if (csType === 'string') {
                      saveBindings += `            Item.${propName} = Txt${propName}.Text ?? "";\n`;
                  } else {
                      saveBindings += `            Item.${propName} = ${csType}.TryParse(Txt${propName}.Text, out var parsed${propName}) ? parsed${propName} : 0;\n`;
                  }
              } else if (f.type === 'DATE' || f.type === 'DATETIME') {
                  entryInputs += `            <Label Text="${propName}" FontSize="12" TextColor="Gray" />
            <DatePicker x:Name="Dp${propName}" Margin="0,0,0,15" />\n`;
                  loadFields += `            Dp${propName}.Date = Item != null && Item.${propName}.HasValue ? Item.${propName}.Value : DateTime.Now;\n`;
                  saveBindings += `            Item.${propName} = Dp${propName}.Date;\n`;
              } else {
                  entryInputs += `            <Label Text="${propName}" FontSize="12" TextColor="Gray" />
            <Entry x:Name="Txt${propName}" Margin="0,0,0,15" />\n`;
                  loadFields += `            Txt${propName}.Text = Item != null ? Item.${propName} : "";\n`;
                  saveBindings += `            Item.${propName} = Txt${propName}.Text ?? "";\n`;
              }
          }
      });

      // Data Template inside CollectionView
      const colItems = table.fields.map(f => {
          const propName = toPascalCase(f.name);
          return `<Label Text="{Binding ${propName}, StringFormat='${propName}: {0}'}" FontSize="14" TextColor="#2C3E50" />`;
      }).join('\n                        ');

      const listXaml = `<ContentPage
    x:Class="${namespace}.Views.${className}ListPage"
    xmlns="http://schemas.microsoft.com/dotnet/2021/maui"
    xmlns:x="http://schemas.microsoft.com/winfx/2009/xaml"
    Title="${table.name} List"
    BackgroundColor="#F4F6F9">

    <Grid RowDefinitions="Auto, *">
        <!-- Top Toolbar -->
        <Border Grid.Row="0" StrokeShape="RoundRectangle 0" BackgroundColor="White" Padding="15" StrokeThickness="0">
            <Grid ColumnDefinitions="*, Auto">
                <VerticalStackLayout Grid.Column="0">
                    <Label Text="${table.name} Einträge" FontSize="20" FontAttributes="Bold" TextColor="{StaticResource AppAccent}" />
                    <Label x:Name="SourceLabel" Text="Schnittstelle: Offline" FontSize="11" TextColor="Gray" />
                </VerticalStackLayout>
                <Button Grid.Column="1" Text="+ Neu" Clicked="OnAddClicked" BackgroundColor="{StaticResource AppPrimary}" TextColor="{StaticResource AppOnPrimary}" HeightRequest="40" />
            </Grid>
        </Border>

        <!-- List View -->
        <CollectionView Grid.Row="1" x:Name="ItemsListView" Margin="15">
            <CollectionView.ItemTemplate>
                <DataTemplate>
                    <Border StrokeShape="RoundRectangle 8" BackgroundColor="White" Padding="15" Margin="0,0,0,10" StrokeThickness="0">
                        <Grid ColumnDefinitions="*, Auto">
                            <VerticalStackLayout Grid.Column="0" Spacing="5">
                                ${colItems}
                            </VerticalStackLayout>
                            <HorizontalStackLayout Grid.Column="1" Spacing="5" VerticalOptions="Center">
                                <Button Text="Edit" Clicked="OnEditClicked" CommandParameter="{Binding .}" BackgroundColor="#F39C12" TextColor="White" HeightRequest="35" WidthRequest="60" />
                                <Button Text="Löschen" Clicked="OnDeleteClicked" CommandParameter="{Binding .}" BackgroundColor="#E74C3C" TextColor="White" HeightRequest="35" WidthRequest="80" />
                            </HorizontalStackLayout>
                        </Grid>
                    </Border>
                </DataTemplate>
            </CollectionView.ItemTemplate>
        </CollectionView>
    </Grid>
</ContentPage>`;

      const listCs = `using System;
using System.Collections.Generic;
using Microsoft.Maui.Controls;
using ${namespace}.Models;
using ${namespace}.Services;

namespace ${namespace}.Views
{
    public partial class ${className}ListPage : ContentPage
    {
        private readonly StorageServiceManager _storageManager;

        public ${className}ListPage()
        {
            InitializeComponent();
            _storageManager = App.Current?.Handler?.MauiContext?.Services.GetService<StorageServiceManager>()!;
        }

        protected override async void OnAppearing()
        {
            base.OnAppearing();
            await RefreshData();
        }

        private async Task RefreshData()
        {
            SourceLabel.Text = $"Datenquelle: {_storageManager.CurrentService.BackendName}";
            try
            {
                var list = await _storageManager.CurrentService.GetAll<${className}>("${table.name}");
                ItemsListView.ItemsSource = list;
            }
            catch (Exception ex)
            {
                await DisplayAlert("Fehler", $"Fehler beim Laden: {ex.Message}", "OK");
            }
        }

        private async void OnAddClicked(object sender, EventArgs e)
        {
            var detailPage = new ${className}DetailPage(null);
            await Navigation.PushModalAsync(detailPage);
        }

        private async void OnEditClicked(object sender, EventArgs e)
        {
            var button = (Button)sender;
            var item = (${className})button.CommandParameter;
            var detailPage = new ${className}DetailPage(item);
            await Navigation.PushModalAsync(detailPage);
        }

        private async void OnDeleteClicked(object sender, EventArgs e)
        {
            var button = (Button)sender;
            var item = (${className})button.CommandParameter;
            bool confirm = await DisplayAlert("Löschen", "Möchten Sie diesen Eintrag wirklich löschen?", "Ja", "Nein");
            if (confirm)
            {
                var idProp = typeof(${className}).GetProperty("Id") ?? typeof(${className}).GetProperty("id");
                var idVal = idProp?.GetValue(item) ?? 0;
                await _storageManager.CurrentService.Delete("${table.name}", idVal);
                await RefreshData();
            }
        }
    }
}`;

      const detailXaml = `<ContentPage
    x:Class="${namespace}.Views.${className}DetailPage"
    xmlns="http://schemas.microsoft.com/dotnet/2021/maui"
    xmlns:x="http://schemas.microsoft.com/winfx/2009/xaml"
    Title="Eintrag Details"
    BackgroundColor="#F4F6F9">

    <ScrollView>
        <VerticalStackLayout Padding="20" Spacing="15">
            <Label x:Name="TitleLabel" Text="Details" FontSize="22" FontAttributes="Bold" TextColor="{StaticResource AppAccent}" />

            <Border StrokeShape="RoundRectangle 8" BackgroundColor="White" Padding="20" StrokeThickness="0">
                <VerticalStackLayout>
                    ${entryInputs}
                </VerticalStackLayout>
            </Border>

            <Grid ColumnDefinitions="*, *" ColumnSpacing="15">
                <Button Grid.Column="0" Text="Abbrechen" Clicked="OnCancelClicked" BackgroundColor="Gray" TextColor="White" />
                <Button Grid.Column="1" Text="Speichern" Clicked="OnSaveClicked" BackgroundColor="#27AE60" TextColor="White" />
            </Grid>
        </VerticalStackLayout>
    </ScrollView>
</ContentPage>`;

      const detailCs = `using System;
using Microsoft.Maui.Controls;
using ${namespace}.Models;
using ${namespace}.Services;

namespace ${namespace}.Views
{
    public partial class ${className}DetailPage : ContentPage
    {
        private readonly StorageServiceManager _storageManager;
        public ${className} Item { get; private set; }
        public bool IsNew { get; private set; }

        public ${className}DetailPage(${className}? item)
        {
            InitializeComponent();
            _storageManager = App.Current?.Handler?.MauiContext?.Services.GetService<StorageServiceManager>()!;
            
            if (item == null)
            {
                Item = new ${className}();
                IsNew = true;
                TitleLabel.Text = "Neuer Eintrag für ${table.name}";
            }
            else
            {
                Item = item;
                IsNew = false;
                TitleLabel.Text = "Eintrag bearbeiten";
            }

            LoadItemData();
        }

        private void LoadItemData()
        {
${loadFields}
        }

        private async void OnSaveClicked(object sender, EventArgs e)
        {
            try
            {
${saveBindings}
                if (IsNew)
                {
                    await _storageManager.CurrentService.Add("${table.name}", Item);
                }
                else
                {
                    var idProp = typeof(${className}).GetProperty("Id") ?? typeof(${className}).GetProperty("id");
                    var idVal = idProp?.GetValue(Item) ?? 0;
                    await _storageManager.CurrentService.Update("${table.name}", idVal, Item);
                }

                await Navigation.PopModalAsync();
            }
            catch (Exception ex)
            {
                await DisplayAlert("Fehler beim Speichern", ex.Message, "OK");
            }
        }

        private async void OnCancelClicked(object sender, EventArgs e)
        {
            await Navigation.PopModalAsync();
        }
    }
}`;

      files.push({ name: `${className}ListPage.xaml`, path: `${root}/Views/${className}ListPage.xaml`, content: listXaml, language: 'xml' });
      files.push({ name: `${className}ListPage.xaml.cs`, path: `${root}/Views/${className}ListPage.xaml.cs`, content: listCs, language: 'csharp' });
      files.push({ name: `${className}DetailPage.xaml`, path: `${root}/Views/${className}DetailPage.xaml`, content: detailXaml, language: 'xml' });
      files.push({ name: `${className}DetailPage.xaml.cs`, path: `${root}/Views/${className}DetailPage.xaml.cs`, content: detailCs, language: 'csharp' });
  });

  // 4. QueriesPage (Abfragen)
  if (selectQueries.length > 0) {
    const queryEntries = selectQueries.map(q => {
      const route = toCamelCase(q.name);
      let rows: any[] = [];
      try {
        rows = executeSelectQuery(q, tables, relationships) || [];
      } catch {
        rows = [];
      }
      const jsonEscaped = JSON.stringify(rows).replace(/"/g, '""');
      return `            { "${q.name.replace(/"/g, '\\"')}", ("${route}", @"${jsonEscaped}") }`;
    }).join(',\n');

    const queriesXaml = `<ContentPage
    x:Class="${namespace}.Views.QueriesPage"
    xmlns="http://schemas.microsoft.com/dotnet/2021/maui"
    xmlns:x="http://schemas.microsoft.com/winfx/2009/xaml"
    Title="Abfragen"
    BackgroundColor="#F4F6F9">

    <Grid RowDefinitions="Auto, *">
        <Border Grid.Row="0" BackgroundColor="White" Padding="15" StrokeThickness="0">
            <VerticalStackLayout Spacing="10">
                <Grid ColumnDefinitions="*, Auto, Auto" ColumnSpacing="10">
                    <Label Grid.Column="0" Text="Abfragen (Queries)" FontSize="20" FontAttributes="Bold" TextColor="{StaticResource AppAccent}" VerticalOptions="Center" />
                    <Button Grid.Column="1" Text="CSV Export" Clicked="OnExportCsvClicked" BackgroundColor="#059669" TextColor="White" HeightRequest="38" />
                    <Button Grid.Column="2" Text="Aktualisieren" Clicked="OnRefreshClicked" BackgroundColor="{StaticResource AppPrimary}" TextColor="{StaticResource AppOnPrimary}" HeightRequest="38" />
                </Grid>
                <Picker x:Name="QueryPicker" Title="Abfrage auswählen..." SelectedIndexChanged="OnQueryChanged" />
                <Label x:Name="StatusLabel" Text="" FontSize="12" TextColor="Gray" />
            </VerticalStackLayout>
        </Border>

        <CollectionView Grid.Row="1" x:Name="ResultsView" Margin="15">
            <CollectionView.ItemTemplate>
                <DataTemplate>
                    <Border StrokeShape="RoundRectangle 8" BackgroundColor="White" Padding="12" Margin="0,0,0,8" StrokeThickness="1" Stroke="#E2E8F0">
                        <Label Text="{Binding Summary}" FontSize="13" TextColor="#1E293B" />
                    </Border>
                </DataTemplate>
            </CollectionView.ItemTemplate>
        </CollectionView>
    </Grid>
</ContentPage>`;

    const queriesCs = `using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using Microsoft.Maui.Controls;
using ${namespace}.Services;

namespace ${namespace}.Views
{
    public class QueryRowDisplay
    {
        public string Summary { get; set; } = "";
        public Dictionary<string, object?> Raw { get; set; } = new();
    }

    public partial class QueriesPage : ContentPage
    {
        private readonly StorageServiceManager _storageManager;
        private readonly Dictionary<string, (string Route, string FallbackJson)> _queries = new()
        {
${queryEntries}
        };
        private ObservableCollection<QueryRowDisplay> _rows = new();

        public QueriesPage()
        {
            InitializeComponent();
            _storageManager = App.Current?.Handler?.MauiContext?.Services.GetService<StorageServiceManager>()!;
            ResultsView.ItemsSource = _rows;
            foreach (var name in _queries.Keys)
            {
                QueryPicker.Items.Add(name);
            }
            if (QueryPicker.Items.Count > 0)
            {
                QueryPicker.SelectedIndex = 0;
            }
        }

        private async void OnQueryChanged(object? sender, EventArgs e) => await LoadSelectedQuery();
        private async void OnRefreshClicked(object? sender, EventArgs e) => await LoadSelectedQuery();

        private async System.Threading.Tasks.Task LoadSelectedQuery()
        {
            if (QueryPicker.SelectedItem is not string name || !_queries.TryGetValue(name, out var info)) return;
            _rows.Clear();
            List<Dictionary<string, object?>>? list = null;

            if (_storageManager != null && _storageManager.CurrentService is ApiService)
            {
                try
                {
                    using var client = new HttpClient { BaseAddress = new Uri("http://localhost:${config.port || 5000}/api/") };
                    var resp = await client.GetAsync($"queries/{info.Route}?page=1&pageSize=200");
                    if (resp.IsSuccessStatusCode)
                    {
                        var json = await resp.Content.ReadAsStringAsync();
                        using var doc = JsonDocument.Parse(json);
                        var arrEl = doc.RootElement.ValueKind == JsonValueKind.Array
                            ? doc.RootElement
                            : (doc.RootElement.TryGetProperty("data", out var d) ? d : default);
                        if (arrEl.ValueKind == JsonValueKind.Array)
                        {
                            list = JsonSerializer.Deserialize<List<Dictionary<string, object?>>>(arrEl.GetRawText());
                        }
                    }
                }
                catch { }
            }

            if (list == null)
            {
                try
                {
                    list = JsonSerializer.Deserialize<List<Dictionary<string, object?>>>(info.FallbackJson);
                }
                catch
                {
                    list = new();
                }
            }

            foreach (var row in list ?? new())
            {
                var summary = string.Join("  |  ", row.Select(kv => $"{kv.Key}: {kv.Value}"));
                _rows.Add(new QueryRowDisplay { Summary = summary, Raw = row });
            }
            StatusLabel.Text = $"{_rows.Count} Datensätze geladen";
        }

        private async void OnExportCsvClicked(object? sender, EventArgs e)
        {
            if (_rows.Count == 0) return;
            var cols = _rows[0].Raw.Keys.ToList();
            var sb = new StringBuilder();
            sb.AppendLine(string.Join(";", cols));
            foreach (var r in _rows)
            {
                sb.AppendLine(string.Join(";", cols.Select(c => $"\\"{Convert.ToString(r.Raw.GetValueOrDefault(c))?.Replace("\\"", "\\"\\"")}\\"")));
            }
            var downloads = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
            Directory.CreateDirectory(downloads);
            var filePath = Path.Combine(downloads, $"abfrage_{DateTime.Now:yyyyMMdd_HHmmss}.csv");
            File.WriteAllText(filePath, sb.ToString(), Encoding.UTF8);
            await DisplayAlertAsync("CSV Export", $"Gespeichert unter:\\n{filePath}", "OK");
        }
    }
}`;

    files.push({ name: 'QueriesPage.xaml', path: `${root}/Views/QueriesPage.xaml`, content: queriesXaml, language: 'xml' });
    files.push({ name: 'QueriesPage.xaml.cs', path: `${root}/Views/QueriesPage.xaml.cs`, content: queriesCs, language: 'csharp' });
  }

  // 5. ReportsPage (Berichte)
  if (reports.length > 0) {
    const reportEntries = reports.map(r => {
      const srcTable = tables.find(t => t.id === r.sourceId);
      const srcName = srcTable ? srcTable.name : (tables[0]?.name || 'Data');
      const srcRoute = toCamelCase(srcName);
      const seedRows = srcTable && 'rows' in srcTable && Array.isArray(srcTable.rows)
        ? srcTable.rows : (Array.isArray(srcTable?.data) ? srcTable.data : []);
      const jsonEscaped = JSON.stringify(seedRows).replace(/"/g, '""');
      return `            { "${r.name.replace(/"/g, '\\"')}", ("${srcName}", "${srcRoute}", @"${jsonEscaped}") }`;
    }).join(',\n');

    const reportsXaml = `<ContentPage
    x:Class="${namespace}.Views.ReportsPage"
    xmlns="http://schemas.microsoft.com/dotnet/2021/maui"
    xmlns:x="http://schemas.microsoft.com/winfx/2009/xaml"
    Title="Berichte"
    BackgroundColor="#F4F6F9">

    <Grid RowDefinitions="Auto, *">
        <Border Grid.Row="0" BackgroundColor="White" Padding="15" StrokeThickness="0">
            <VerticalStackLayout Spacing="10">
                <Grid ColumnDefinitions="*, Auto, Auto" ColumnSpacing="10">
                    <Label Grid.Column="0" Text="Berichte (Reports)" FontSize="20" FontAttributes="Bold" TextColor="{StaticResource AppAccent}" VerticalOptions="Center" />
                    <Button Grid.Column="1" Text="CSV Export" Clicked="OnExportCsvClicked" BackgroundColor="#059669" TextColor="White" HeightRequest="38" />
                    <Button Grid.Column="2" Text="Aktualisieren" Clicked="OnRefreshClicked" BackgroundColor="{StaticResource AppPrimary}" TextColor="{StaticResource AppOnPrimary}" HeightRequest="38" />
                </Grid>
                <Picker x:Name="ReportPicker" Title="Bericht auswählen..." SelectedIndexChanged="OnReportChanged" />
                <Label x:Name="SummaryLabel" Text="" FontSize="12" TextColor="Gray" />
            </VerticalStackLayout>
        </Border>

        <CollectionView Grid.Row="1" x:Name="ReportRowsView" Margin="15">
            <CollectionView.ItemTemplate>
                <DataTemplate>
                    <Border StrokeShape="RoundRectangle 8" BackgroundColor="White" Padding="12" Margin="0,0,0,8" StrokeThickness="1" Stroke="#E2E8F0">
                        <Label Text="{Binding Summary}" FontSize="13" TextColor="#1E293B" />
                    </Border>
                </DataTemplate>
            </CollectionView.ItemTemplate>
        </CollectionView>
    </Grid>
</ContentPage>`;

    const reportsCs = `using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using Microsoft.Maui.Controls;
using ${namespace}.Services;

namespace ${namespace}.Views
{
    public class ReportRowDisplay
    {
        public string Summary { get; set; } = "";
        public Dictionary<string, object?> Raw { get; set; } = new();
    }

    public partial class ReportsPage : ContentPage
    {
        private readonly StorageServiceManager _storageManager;
        private readonly Dictionary<string, (string TableName, string Route, string FallbackJson)> _reports = new()
        {
${reportEntries}
        };
        private ObservableCollection<ReportRowDisplay> _rows = new();

        public ReportsPage()
        {
            InitializeComponent();
            _storageManager = App.Current?.Handler?.MauiContext?.Services.GetService<StorageServiceManager>()!;
            ReportRowsView.ItemsSource = _rows;
            foreach (var name in _reports.Keys)
            {
                ReportPicker.Items.Add(name);
            }
            if (ReportPicker.Items.Count > 0)
            {
                ReportPicker.SelectedIndex = 0;
            }
        }

        private async void OnReportChanged(object? sender, EventArgs e) => await LoadSelectedReport();
        private async void OnRefreshClicked(object? sender, EventArgs e) => await LoadSelectedReport();

        private async System.Threading.Tasks.Task LoadSelectedReport()
        {
            if (ReportPicker.SelectedItem is not string name || !_reports.TryGetValue(name, out var info)) return;
            _rows.Clear();
            List<Dictionary<string, object?>>? list = null;

            if (_storageManager != null && _storageManager.CurrentService is ApiService)
            {
                try
                {
                    using var client = new HttpClient { BaseAddress = new Uri("http://localhost:${config.port || 5000}/api/") };
                    var resp = await client.GetAsync($"{info.Route}?page=1&pageSize=200");
                    if (resp.IsSuccessStatusCode)
                    {
                        var json = await resp.Content.ReadAsStringAsync();
                        using var doc = JsonDocument.Parse(json);
                        var arrEl = doc.RootElement.ValueKind == JsonValueKind.Array
                            ? doc.RootElement
                            : (doc.RootElement.TryGetProperty("data", out var d) ? d : default);
                        if (arrEl.ValueKind == JsonValueKind.Array)
                        {
                            list = JsonSerializer.Deserialize<List<Dictionary<string, object?>>>(arrEl.GetRawText());
                        }
                    }
                }
                catch { }
            }

            if (list == null)
            {
                try
                {
                    list = JsonSerializer.Deserialize<List<Dictionary<string, object?>>>(info.FallbackJson);
                }
                catch
                {
                    list = new();
                }
            }

            foreach (var row in list ?? new())
            {
                var summary = string.Join("  |  ", row.Select(kv => $"{kv.Key}: {kv.Value}"));
                _rows.Add(new ReportRowDisplay { Summary = summary, Raw = row });
            }
            SummaryLabel.Text = $"Bericht '{name}' · {_rows.Count} Datensätze";
        }

        private async void OnExportCsvClicked(object? sender, EventArgs e)
        {
            if (_rows.Count == 0) return;
            var cols = _rows[0].Raw.Keys.ToList();
            var sb = new StringBuilder();
            sb.AppendLine(string.Join(";", cols));
            foreach (var r in _rows)
            {
                sb.AppendLine(string.Join(";", cols.Select(c => $"\\"{Convert.ToString(r.Raw.GetValueOrDefault(c))?.Replace("\\"", "\\"\\"")}\\"")));
            }
            var downloads = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
            Directory.CreateDirectory(downloads);
            var filePath = Path.Combine(downloads, $"bericht_{DateTime.Now:yyyyMMdd_HHmmss}.csv");
            File.WriteAllText(filePath, sb.ToString(), Encoding.UTF8);
            await DisplayAlertAsync("CSV Export", $"Gespeichert unter:\\n{filePath}", "OK");
        }
    }
}`;

    files.push({ name: 'ReportsPage.xaml', path: `${root}/Views/ReportsPage.xaml`, content: reportsXaml, language: 'xml' });
    files.push({ name: 'ReportsPage.xaml.cs', path: `${root}/Views/ReportsPage.xaml.cs`, content: reportsCs, language: 'csharp' });
  }

  return files;
};
