FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY ["src/BuildingBlocks/BuildingBlocks.csproj", "src/BuildingBlocks/"]
COPY ["src/Audit.Worker/Audit.Worker.csproj", "src/Audit.Worker/"]
RUN dotnet restore "src/Audit.Worker/Audit.Worker.csproj"

COPY ["src/BuildingBlocks/", "src/BuildingBlocks/"]
COPY ["src/Audit.Worker/", "src/Audit.Worker/"]
RUN dotnet publish "src/Audit.Worker/Audit.Worker.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "Audit.Worker.dll"]
